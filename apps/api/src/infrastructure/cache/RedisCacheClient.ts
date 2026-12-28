import net from 'node:net';
import tls from 'node:tls';
import type {
  CacheConnectivityStatus,
  CachePort,
  CacheSetOptions
} from '../../domain/services/CachePort.js';

type RespValue = string | number | null | RespValue[];

interface ParsedResp {
  value: RespValue;
  nextOffset: number;
  errorMessage?: string;
}

interface PendingCommand {
  resolve: (value: RespValue) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

interface ParsedRedisConfig {
  host: string;
  port: number;
  tls: boolean;
  username: string | null;
  password: string | null;
  db: number;
}

const DEFAULT_COMMAND_TIMEOUT_MS = 250;
const MIN_RECONNECT_DELAY_MS = 500;
const MAX_RECONNECT_DELAY_MS = 10_000;
const MAX_READ_BUFFER_BYTES = 16 * 1024 * 1024;
const CRLF = Buffer.from('\r\n');

function encodeCommand(args: readonly string[]): Buffer {
  const parts: Buffer[] = [Buffer.from(`*${args.length}\r\n`, 'utf8')];
  for (const arg of args) {
    const argBuf = Buffer.from(arg, 'utf8');
    parts.push(Buffer.from(`$${argBuf.length}\r\n`, 'utf8'));
    parts.push(argBuf);
    parts.push(CRLF);
  }
  return Buffer.concat(parts);
}

function tryParseResp(buffer: Buffer, offset: number): ParsedResp | null {
  if (offset >= buffer.length) {
    return null;
  }

  const prefix = buffer[offset];
  const lineEnd = buffer.indexOf(CRLF, offset + 1);
  if (lineEnd === -1) {
    return null;
  }

  if (prefix === 0x2b) {
    return {
      value: buffer.subarray(offset + 1, lineEnd).toString('utf8'),
      nextOffset: lineEnd + 2
    };
  }

  if (prefix === 0x2d) {
    const message = buffer.subarray(offset + 1, lineEnd).toString('utf8');
    return {
      value: null,
      nextOffset: lineEnd + 2,
      errorMessage: `Redis error: ${message}`
    };
  }

  if (prefix === 0x3a) {
    const numeric = Number.parseInt(buffer.subarray(offset + 1, lineEnd).toString('ascii'), 10);
    return {
      value: numeric,
      nextOffset: lineEnd + 2
    };
  }

  if (prefix === 0x24) {
    const length = Number.parseInt(buffer.subarray(offset + 1, lineEnd).toString('ascii'), 10);
    if (Number.isNaN(length)) {
      throw new Error('Invalid RESP bulk string length.');
    }
    if (length === -1) {
      return { value: null, nextOffset: lineEnd + 2 };
    }
    const start = lineEnd + 2;
    const end = start + length;
    if (buffer.length < end + 2) {
      return null;
    }
    return {
      value: buffer.subarray(start, end).toString('utf8'),
      nextOffset: end + 2
    };
  }

  if (prefix === 0x2a) {
    const count = Number.parseInt(buffer.subarray(offset + 1, lineEnd).toString('ascii'), 10);
    if (Number.isNaN(count)) {
      throw new Error('Invalid RESP array length.');
    }
    if (count === -1) {
      return { value: null, nextOffset: lineEnd + 2 };
    }
    const items: RespValue[] = [];
    let cursor = lineEnd + 2;
    for (let i = 0; i < count; i += 1) {
      const parsed = tryParseResp(buffer, cursor);
      if (!parsed) {
        return null;
      }
      items.push(parsed.value);
      cursor = parsed.nextOffset;
    }
    return {
      value: items,
      nextOffset: cursor
    };
  }

  throw new Error(`Unsupported RESP type prefix: ${prefix}`);
}

function parseRedisUrl(rawUrl: string): ParsedRedisConfig {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'redis:' && parsed.protocol !== 'rediss:') {
    throw new Error('REDIS_URL must use redis:// or rediss:// protocol.');
  }
  const dbPath = parsed.pathname.replace(/^\/+/, '');
  const db = dbPath.length > 0 ? Number.parseInt(dbPath, 10) : 0;
  const port = parsed.port.length > 0 ? Number.parseInt(parsed.port, 10) : 6379;

  return {
    host: parsed.hostname || '127.0.0.1',
    port: Number.isInteger(port) && port > 0 && port <= 65535 ? port : 6379,
    tls: parsed.protocol === 'rediss:',
    username: parsed.username ? decodeURIComponent(parsed.username) : null,
    password: parsed.password ? decodeURIComponent(parsed.password) : null,
    db: Number.isInteger(db) && db >= 0 ? db : 0
  };
}

function normalizePrefix(rawPrefix: string): string {
  const cleaned = rawPrefix.trim().replace(/:+$/, '');
  return cleaned.length > 0 ? `${cleaned}:` : 'JOBBOARD:';
}

export class NoopCacheClient implements CachePort {
  async get<T>(_key: string): Promise<T | null> {
    return null;
  }

  async set<T>(_key: string, _value: T, _options: CacheSetOptions): Promise<void> {}

  async delete(_key: string): Promise<void> {}

  async invalidateScopes(_scopes: readonly string[]): Promise<void> {}

  async checkConnectivity(): Promise<CacheConnectivityStatus> {
    return 'not_configured';
  }

  async close(): Promise<void> {}
}

export class RedisCacheClient implements CachePort {
  private readonly config: ParsedRedisConfig;
  private readonly keyPrefix: string;
  private readonly commandTimeoutMs: number;

  private socket: net.Socket | tls.TLSSocket | null = null;
  private readBuffer: Buffer<ArrayBufferLike> = Buffer.alloc(0);
  private pending: PendingCommand[] = [];
  private ready = false;
  private connectPromise: Promise<void> | null = null;
  private closed = false;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    redisUrl: string,
    rawKeyPrefix = 'JOBBOARD',
    commandTimeoutMs = DEFAULT_COMMAND_TIMEOUT_MS
  ) {
    this.config = parseRedisUrl(redisUrl);
    this.keyPrefix = normalizePrefix(rawKeyPrefix);
    this.commandTimeoutMs = commandTimeoutMs;
  }

  formatKey(key: string): string {
    return key.startsWith(this.keyPrefix) ? key : `${this.keyPrefix}${key}`;
  }

  formatScopeIndexKey(scope: string): string {
    return `${this.keyPrefix}idx:${scope}`;
  }

  async get<T>(key: string): Promise<T | null> {
    try {
      const reply = await this.sendCommand(['GET', this.formatKey(key)]);
      if (typeof reply !== 'string') {
        return null;
      }
      return JSON.parse(reply) as T;
    } catch {
      return null;
    }
  }

  async set<T>(key: string, value: T, options: CacheSetOptions): Promise<void> {
    if (!Number.isFinite(options.ttlSeconds) || options.ttlSeconds <= 0) {
      return;
    }
    const ttl = Math.max(1, Math.floor(options.ttlSeconds));
    const fullKey = this.formatKey(key);
    const serialized = JSON.stringify(value);
    const scopes = options.scopes ?? [];

    try {
      const commands: Promise<RespValue>[] = [
        this.sendCommand(['SET', fullKey, serialized, 'EX', String(ttl)])
      ];
      for (const scope of new Set(scopes)) {
        const indexKey = this.formatScopeIndexKey(scope);
        commands.push(this.sendCommand(['SADD', indexKey, fullKey]));
        commands.push(this.sendCommand(['EXPIRE', indexKey, String(ttl)]));
      }
      await Promise.all(commands);
    } catch {
      return;
    }
  }

  async delete(key: string): Promise<void> {
    try {
      await this.sendCommand(['DEL', this.formatKey(key)]);
    } catch {
      return;
    }
  }

  async invalidateScopes(scopes: readonly string[]): Promise<void> {
    const uniqueScopes = Array.from(new Set(scopes.filter((scope) => scope.trim().length > 0)));
    if (uniqueScopes.length === 0) {
      return;
    }

    try {
      const indexKeys = uniqueScopes.map((scope) => this.formatScopeIndexKey(scope));
      const memberLists = await Promise.all(
        indexKeys.map((indexKey) => this.sendCommand(['SMEMBERS', indexKey]))
      );
      const keysToDelete = new Set<string>(indexKeys);
      for (const members of memberLists) {
        if (!Array.isArray(members)) {
          continue;
        }
        for (const member of members) {
          if (typeof member === 'string' && member.startsWith(this.keyPrefix)) {
            keysToDelete.add(member);
          }
        }
      }
      if (keysToDelete.size > 0) {
        await this.sendCommand(['DEL', ...Array.from(keysToDelete)]);
      }
    } catch {
      return;
    }
  }

  async checkConnectivity(): Promise<CacheConnectivityStatus> {
    if (this.closed) {
      return 'error';
    }
    try {
      const reply = await this.sendCommand(['PING']);
      return reply === 'PONG' ? 'connected' : 'error';
    } catch {
      return 'error';
    }
  }

  async close(): Promise<void> {
    this.closed = true;
    this.ready = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.failPending(new Error('Redis client closed.'));
    const socket = this.socket;
    this.socket = null;
    if (socket) {
      socket.destroy();
    }
  }

  private async ensureConnected(): Promise<void> {
    if (this.closed) {
      throw new Error('Redis client is closed.');
    }
    if (this.ready && this.socket && !this.socket.destroyed) {
      return;
    }
    if (this.connectPromise) {
      return this.connectPromise;
    }

    this.connectPromise = this.openConnection().finally(() => {
      this.connectPromise = null;
    });
    return this.connectPromise;
  }

  private async openConnection(): Promise<void> {
    this.readBuffer = Buffer.alloc(0);

    const socket = this.config.tls
      ? tls.connect({ host: this.config.host, port: this.config.port, servername: this.config.host })
      : net.connect({ host: this.config.host, port: this.config.port });

    socket.setNoDelay(true);
    socket.setKeepAlive(true, 30_000);
    this.socket = socket;

    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        socket.destroy(new Error('Redis connect timeout.'));
      }, this.commandTimeoutMs);
      timeout.unref();

      const onError = (error: Error) => {
        clearTimeout(timeout);
        this.handleSocketFailure(error);
        reject(error);
      };

      const onConnect = async () => {
        clearTimeout(timeout);
        socket.off('error', onError);
        socket.on('data', (chunk: Buffer) => this.handleData(chunk));
        socket.on('error', (error: Error) => this.handleSocketFailure(error));
        socket.on('close', () => this.handleSocketFailure(new Error('Redis socket closed.')));
        try {
          await this.runHandshake(socket);
          this.ready = true;
          this.reconnectAttempts = 0;
          socket.unref();
          resolve();
        } catch (error) {
          this.handleSocketFailure(
            error instanceof Error ? error : new Error('Redis handshake failed.')
          );
          reject(error);
        }
      };

      socket.once('error', onError);
      socket.once(this.config.tls ? 'secureConnect' : 'connect', () => {
        void onConnect();
      });
    });
  }

  private async runHandshake(socket: net.Socket | tls.TLSSocket): Promise<void> {
    if (this.config.password !== null) {
      const args =
        this.config.username !== null
          ? ['AUTH', this.config.username, this.config.password]
          : ['AUTH', this.config.password];
      await this.writeRawCommand(socket, args);
    }
    if (this.config.db > 0) {
      await this.writeRawCommand(socket, ['SELECT', String(this.config.db)]);
    }
  }

  private async sendCommand(args: readonly string[]): Promise<RespValue> {
    await this.ensureConnected();
    const socket = this.socket;
    if (!socket || socket.destroyed || !this.ready) {
      throw new Error('Redis socket is not ready.');
    }
    return this.writeRawCommand(socket, args);
  }

  private writeRawCommand(
    socket: net.Socket | tls.TLSSocket,
    args: readonly string[]
  ): Promise<RespValue> {
    return new Promise<RespValue>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.handleSocketFailure(new Error('Redis command timeout.'));
      }, this.commandTimeoutMs);
      timer.unref();

      this.pending.push({ resolve, reject, timer });
      socket.ref();
      try {
        socket.write(encodeCommand(args));
      } catch (error) {
        const entry = this.pending.pop();
        if (entry) {
          clearTimeout(entry.timer);
        }
        if (this.pending.length === 0 && !socket.destroyed) {
          socket.unref();
        }
        reject(error instanceof Error ? error : new Error('Redis write failed.'));
      }
    });
  }

  private handleData(chunk: Buffer): void {
    this.readBuffer =
      this.readBuffer.length === 0 ? chunk : Buffer.concat([this.readBuffer, chunk]);

    if (this.readBuffer.length > MAX_READ_BUFFER_BYTES) {
      this.handleSocketFailure(new Error('Redis response buffer exceeded limit.'));
      return;
    }

    let offset = 0;
    try {
      while (offset < this.readBuffer.length) {
        const parsed = tryParseResp(this.readBuffer, offset);
        if (!parsed) {
          break;
        }
        offset = parsed.nextOffset;
        const entry = this.pending.shift();
        if (entry) {
          clearTimeout(entry.timer);
          if (parsed.errorMessage) {
            entry.reject(new Error(parsed.errorMessage));
          } else {
            entry.resolve(parsed.value);
          }
        }
      }
      if (this.pending.length === 0 && this.socket && !this.socket.destroyed) {
        this.socket.unref();
      }
    } catch (error) {
      const err = error instanceof Error ? error : new Error('Redis protocol error.');
      const entry = this.pending.shift();
      if (entry) {
        clearTimeout(entry.timer);
        entry.reject(err);
      }
      this.handleSocketFailure(err);
      return;
    }

    this.readBuffer =
      offset === 0
        ? this.readBuffer
        : offset >= this.readBuffer.length
          ? Buffer.alloc(0)
          : this.readBuffer.subarray(offset);
  }

  private handleSocketFailure(error: Error): void {
    this.ready = false;
    this.readBuffer = Buffer.alloc(0);
    const socket = this.socket;
    this.socket = null;
    if (socket && !socket.destroyed) {
      socket.destroy();
    }
    this.failPending(error);
    this.scheduleReconnect();
  }

  private failPending(error: Error): void {
    const queue = this.pending;
    this.pending = [];
    for (const entry of queue) {
      clearTimeout(entry.timer);
      entry.reject(error);
    }
  }

  private scheduleReconnect(): void {
    if (this.closed || this.reconnectTimer) {
      return;
    }
    const delay = Math.min(
      MAX_RECONNECT_DELAY_MS,
      MIN_RECONNECT_DELAY_MS * Math.pow(2, this.reconnectAttempts)
    );
    this.reconnectAttempts = Math.min(this.reconnectAttempts + 1, 6);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.ensureConnected().catch(() => {});
    }, delay);
    this.reconnectTimer.unref();
  }
}

export function createCacheClient(
  redisUrl: string | undefined,
  keyPrefix = 'JOBBOARD'
): CachePort {
  const trimmed = redisUrl?.trim() ?? '';
  if (trimmed.length === 0) {
    return new NoopCacheClient();
  }
  return new RedisCacheClient(trimmed, keyPrefix);
}
