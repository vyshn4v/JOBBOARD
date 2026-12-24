import { randomBytes } from 'node:crypto';
import net from 'node:net';
import tls from 'node:tls';
import { DomainError } from '../../domain/errors/DomainError.js';
import type { EmailMessage, EmailSenderPort } from '../../domain/services/EmailSenderPort.js';

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

interface SmtpResponse {
  code: number;
  lines: string[];
}

export interface SmtpSocketLike {
  on(event: 'data', listener: (chunk: Buffer) => void): this;
  on(event: 'error', listener: (err: Error) => void): this;
  on(event: 'close', listener: () => void): this;
  off(event: 'data', listener: (chunk: Buffer) => void): this;
  off(event: 'error', listener: (err: Error) => void): this;
  off(event: 'close', listener: () => void): this;
  write(data: string): boolean;
  end(): void;
  destroy(): void;
  resume(): this;
  setTimeout(timeoutMs: number, callback?: () => void): this;
}

export type SmtpConnectFn = (config: SmtpConfig) => Promise<SmtpSocketLike>;
export type SmtpUpgradeTlsFn = (socket: SmtpSocketLike, host: string) => Promise<SmtpSocketLike>;

const SMTP_TIMEOUT_MS = 15_000;

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function extractAddress(rawAddress: string): string {
  const cleaned = sanitizeHeaderValue(rawAddress);
  const angleMatch = cleaned.match(/<([^<>]+)>/);
  const candidate = (angleMatch?.[1] ?? cleaned).trim();
  if (!candidate || /[\s<>]/.test(candidate) || !candidate.includes('@')) {
    throw new DomainError('VALIDATION', 'Invalid email address configured for SMTP delivery.');
  }
  return candidate;
}

function wrapBase64Lines(value: string): string {
  const encoded = Buffer.from(value, 'utf8').toString('base64');
  const lines: string[] = [];
  for (let i = 0; i < encoded.length; i += 76) {
    lines.push(encoded.slice(i, i + 76));
  }
  return lines.join('\r\n');
}

function encodeMimeHeader(value: string): string {
  const sanitized = sanitizeHeaderValue(value);
  if (/^[\x20-\x7e]*$/.test(sanitized)) {
    return sanitized;
  }
  return `=?UTF-8?B?${Buffer.from(sanitized, 'utf8').toString('base64')}?=`;
}

function dotStuff(content: string): string {
  return content.replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..');
}

export function buildMimeMessage(from: string, message: EmailMessage): string {
  const boundary = `jobboard_${randomBytes(12).toString('hex')}`;
  const fromAddr = extractAddress(from);
  const toAddr = extractAddress(message.to);
  const domainPart = fromAddr.split('@')[1] ?? 'localhost';
  const messageId = `<${randomBytes(12).toString('hex')}@${domainPart}>`;
  const formattedFrom = sanitizeHeaderValue(from);

  const headers = [
    `From: ${formattedFrom}`,
    `To: ${toAddr}`,
    `Subject: ${encodeMimeHeader(message.subject)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: ${messageId}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`
  ];

  const body = [
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    wrapBase64Lines(message.text),
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    wrapBase64Lines(message.html),
    `--${boundary}--`
  ];

  return dotStuff(`${headers.join('\r\n')}\r\n\r\n${body.join('\r\n')}\r\n`);
}

class SmtpSession {
  private buffer = '';
  private pendingResolve: ((response: SmtpResponse) => void) | null = null;
  private pendingReject: ((error: Error) => void) | null = null;
  private pendingLines: string[] = [];
  private queuedResponses: SmtpResponse[] = [];
  private closed = false;

  private readonly onData = (chunk: Buffer): void => {
    this.buffer += chunk.toString('utf8');
    let newlineIndex = this.buffer.indexOf('\n');
    while (newlineIndex !== -1) {
      const line = this.buffer.slice(0, newlineIndex).replace(/\r$/, '');
      this.buffer = this.buffer.slice(newlineIndex + 1);
      this.handleLine(line);
      newlineIndex = this.buffer.indexOf('\n');
    }
  };

  private readonly onError = (err: Error): void => {
    this.failPending(err);
  };

  private readonly onClose = (): void => {
    this.closed = true;
    this.failPending(new Error('SMTP connection closed unexpectedly.'));
  };

  constructor(private socket: SmtpSocketLike) {
    this.attach(socket);
  }

  private attach(socket: SmtpSocketLike): void {
    socket.on('data', this.onData);
    socket.on('error', this.onError);
    socket.on('close', this.onClose);
    socket.setTimeout(SMTP_TIMEOUT_MS, () => {
      this.failPending(new Error('SMTP connection timed out.'));
      socket.destroy();
    });
    socket.resume();
  }

  private detach(socket: SmtpSocketLike): void {
    socket.off('data', this.onData);
    socket.off('error', this.onError);
    socket.off('close', this.onClose);
    socket.setTimeout(0);
  }

  private handleLine(line: string): void {
    this.pendingLines.push(line);
    const completeMatch = line.match(/^(\d{3}) (.*)$/);
    if (!completeMatch?.[1]) {
      return;
    }
    const code = Number.parseInt(completeMatch[1], 10);
    const lines = this.pendingLines;
    this.pendingLines = [];
    const resolve = this.pendingResolve;
    this.pendingResolve = null;
    this.pendingReject = null;
    if (resolve) {
      resolve({ code, lines });
    } else {
      this.queuedResponses.push({ code, lines });
    }
  }

  private failPending(error: Error): void {
    const reject = this.pendingReject;
    this.pendingResolve = null;
    this.pendingReject = null;
    this.pendingLines = [];
    reject?.(error);
  }

  readResponse(): Promise<SmtpResponse> {
    const queued = this.queuedResponses.shift();
    if (queued) {
      return Promise.resolve(queued);
    }
    if (this.closed) {
      return Promise.reject(new Error('SMTP connection is closed.'));
    }
    return new Promise((resolve, reject) => {
      this.pendingResolve = resolve;
      this.pendingReject = reject;
    });
  }

  async sendCommand(command: string, expectedCodes: number[]): Promise<SmtpResponse> {
    const responsePromise = this.readResponse();
    this.socket.write(`${command}\r\n`);
    const response = await responsePromise;
    if (!expectedCodes.includes(response.code)) {
      throw new DomainError(
        'EXTERNAL_SERVICE',
        `SMTP error (${response.code}): ${response.lines.join(' ')}`
      );
    }
    return response;
  }

  async sendRawData(data: string, expectedCodes: number[]): Promise<SmtpResponse> {
    const responsePromise = this.readResponse();
    this.socket.write(`${data}.\r\n`);
    const response = await responsePromise;
    if (!expectedCodes.includes(response.code)) {
      throw new DomainError(
        'EXTERNAL_SERVICE',
        `SMTP error (${response.code}): ${response.lines.join(' ')}`
      );
    }
    return response;
  }

  async upgradeTls(
    host: string,
    upgradeFn: SmtpUpgradeTlsFn
  ): Promise<void> {
    const previousSocket = this.socket;
    this.detach(previousSocket);
    this.buffer = '';
    this.pendingLines = [];
    this.queuedResponses = [];
    const upgraded = await upgradeFn(previousSocket, host);
    this.socket = upgraded;
    this.attach(upgraded);
  }

  close(): void {
    this.detach(this.socket);
    this.socket.destroy();
  }
}

async function defaultConnect(config: SmtpConfig): Promise<SmtpSocketLike> {
  return new Promise((resolve, reject) => {
    const socket = config.secure
      ? tls.connect({
          host: config.host,
          port: config.port,
          servername: config.host
        })
      : net.connect({
          host: config.host,
          port: config.port
        });

    const handleTimeout = () => {
      socket.destroy();
      reject(new Error('SMTP connection timed out.'));
    };
    const handleError = (err: Error) => {
      socket.off('timeout', handleTimeout);
      socket.destroy();
      reject(err);
    };
    const handleConnect = () => {
      socket.off('error', handleError);
      socket.off('timeout', handleTimeout);
      socket.pause();
      socket.setTimeout(0);
      resolve(socket as unknown as SmtpSocketLike);
    };

    socket.setTimeout(SMTP_TIMEOUT_MS, handleTimeout);
    socket.once(config.secure ? 'secureConnect' : 'connect', handleConnect);
    socket.once('error', handleError);
  });
}

async function defaultUpgradeTls(
  socket: SmtpSocketLike,
  host: string
): Promise<SmtpSocketLike> {
  return new Promise((resolve, reject) => {
    const tlsSocket = tls.connect({
      socket: socket as unknown as net.Socket,
      servername: host
    });
    const handleTimeout = () => {
      tlsSocket.destroy();
      reject(new Error('SMTP STARTTLS timed out.'));
    };
    const handleError = (err: Error) => {
      tlsSocket.off('timeout', handleTimeout);
      tlsSocket.destroy();
      reject(err);
    };
    tlsSocket.setTimeout(SMTP_TIMEOUT_MS, handleTimeout);
    tlsSocket.once('secureConnect', () => {
      tlsSocket.off('error', handleError);
      tlsSocket.off('timeout', handleTimeout);
      tlsSocket.pause();
      tlsSocket.setTimeout(0);
      resolve(tlsSocket as unknown as SmtpSocketLike);
    });
    tlsSocket.once('error', handleError);
  });
}

export class SmtpEmailClient implements EmailSenderPort {
  constructor(
    private readonly config: SmtpConfig,
    private readonly connectFn: SmtpConnectFn = defaultConnect,
    private readonly upgradeTlsFn: SmtpUpgradeTlsFn = defaultUpgradeTls
  ) {}

  isConfigured(): boolean {
    return (
      this.config.host.trim().length > 0 &&
      this.config.port > 0 &&
      this.config.user.trim().length > 0 &&
      this.config.pass.length > 0
    );
  }

  async sendEmail(message: EmailMessage): Promise<void> {
    if (!this.isConfigured()) {
      throw new DomainError('EXTERNAL_SERVICE', 'SMTP credentials are not configured.');
    }

    const fromAddress = this.config.from.trim() || this.config.user.trim();
    const envelopeFrom = extractAddress(fromAddress);
    const envelopeTo = extractAddress(message.to);
    const mimePayload = buildMimeMessage(fromAddress, message);

    const socket = await this.connectFn(this.config);
    const session = new SmtpSession(socket);

    try {
      const greeting = await session.readResponse();
      if (greeting.code !== 220) {
        throw new DomainError(
          'EXTERNAL_SERVICE',
          `SMTP greeting error (${greeting.code}): ${greeting.lines.join(' ')}`
        );
      }

      const ehlo = await session.sendCommand('EHLO jobboard.local', [250]);
      const supportsStartTls = ehlo.lines.some((line) => line.toUpperCase().includes('STARTTLS'));

      if (!this.config.secure && supportsStartTls) {
        await session.sendCommand('STARTTLS', [220]);
        await session.upgradeTls(this.config.host, this.upgradeTlsFn);
        await session.sendCommand('EHLO jobboard.local', [250]);
      }

      await session.sendCommand('AUTH LOGIN', [334]);
      await session.sendCommand(Buffer.from(this.config.user, 'utf8').toString('base64'), [334]);
      await session.sendCommand(Buffer.from(this.config.pass, 'utf8').toString('base64'), [235]);

      await session.sendCommand(`MAIL FROM:<${envelopeFrom}>`, [250]);
      await session.sendCommand(`RCPT TO:<${envelopeTo}>`, [250, 251]);
      await session.sendCommand('DATA', [354]);
      await session.sendRawData(mimePayload, [250]);

      await session.sendCommand('QUIT', [221]).catch(() => undefined);
    } catch (error) {
      if (error instanceof DomainError) {
        throw error;
      }
      const detail = error instanceof Error ? error.message : 'SMTP delivery failed.';
      throw new DomainError('EXTERNAL_SERVICE', detail);
    } finally {
      session.close();
    }
  }
}
