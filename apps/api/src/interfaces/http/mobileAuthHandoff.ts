import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export interface MobileAuthHandoffEntry {
  sessionId: string;
  signedSessionId: string;
  sessionExpiresAt: Date;
}

interface StoredHandoffRecord extends MobileAuthHandoffEntry {
  codeChallenge: string;
  expiresAtMs: number;
}

const MAX_PENDING_HANDOFFS = 64;
const HANDOFF_TTL_MS = 60_000;

function hashCode(code: string): string {
  return createHash('sha256').update(code, 'utf8').digest('hex');
}

function safeEqualStrings(left: string, right: string): boolean {
  const leftBuf = Buffer.from(left, 'utf8');
  const rightBuf = Buffer.from(right, 'utf8');
  if (leftBuf.length !== rightBuf.length) {
    return false;
  }
  return timingSafeEqual(leftBuf, rightBuf);
}

export class MobileAuthHandoffStore {
  private readonly records = new Map<string, StoredHandoffRecord>();

  private pruneExpired(nowMs: number): void {
    for (const [key, record] of this.records) {
      if (record.expiresAtMs <= nowMs) {
        this.records.delete(key);
      }
    }
  }

  issue(
    sessionId: string,
    signedSessionId: string,
    codeChallenge: string,
    sessionExpiresAt: Date,
    nowMs = Date.now()
  ): string {
    this.pruneExpired(nowMs);
    if (this.records.size >= MAX_PENDING_HANDOFFS) {
      const oldestKey = this.records.keys().next().value;
      if (oldestKey !== undefined) {
        this.records.delete(oldestKey);
      }
    }
    const code = randomBytes(32).toString('base64url');
    this.records.set(hashCode(code), {
      sessionId,
      signedSessionId,
      sessionExpiresAt,
      codeChallenge,
      expiresAtMs: nowMs + HANDOFF_TTL_MS
    });
    return code;
  }

  consume(code: string, codeVerifier: string, nowMs = Date.now()): MobileAuthHandoffEntry | null {
    this.pruneExpired(nowMs);
    const key = hashCode(code);
    const record = this.records.get(key);
    if (!record) {
      return null;
    }
    this.records.delete(key);
    if (record.expiresAtMs <= nowMs) {
      return null;
    }
    const derivedChallenge = createHash('sha256').update(codeVerifier, 'utf8').digest('base64url');
    if (!safeEqualStrings(derivedChallenge, record.codeChallenge)) {
      return null;
    }
    return {
      sessionId: record.sessionId,
      signedSessionId: record.signedSessionId,
      sessionExpiresAt: record.sessionExpiresAt
    };
  }
}
