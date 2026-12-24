import type { IncomingMessage, ServerResponse } from 'node:http';
import type { CookieSigner } from '../../infrastructure/security/CookieSigner.js';

export const SESSION_COOKIE_NAME = 'jobboard_sid';
export const OAUTH_TX_COOKIE_NAME = 'jobboard_oauth_tx';
export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;
export const OAUTH_TX_MAX_AGE_SECONDS = 10 * 60;

export interface SerializeCookieOptions {
  path: string;
  httpOnly: boolean;
  sameSite: 'Lax' | 'Strict' | 'None';
  secure: boolean;
  maxAgeSeconds?: number | undefined;
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) {
    return {};
  }

  const parsed: Record<string, string> = {};
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const equalsIndex = pair.indexOf('=');
    if (equalsIndex <= 0) {
      continue;
    }
    const rawKey = pair.slice(0, equalsIndex).trim();
    const rawValue = pair.slice(equalsIndex + 1).trim();
    if (!rawKey) {
      continue;
    }
    try {
      parsed[rawKey] = decodeURIComponent(rawValue);
    } catch {
      parsed[rawKey] = rawValue;
    }
  }
  return parsed;
}

export function serializeCookie(
  name: string,
  value: string,
  options: SerializeCookieOptions
): string {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${options.path}`, `SameSite=${options.sameSite}`];
  if (options.httpOnly) {
    parts.push('HttpOnly');
  }
  if (options.secure) {
    parts.push('Secure');
  }
  if (options.maxAgeSeconds !== undefined) {
    parts.push(`Max-Age=${Math.max(0, Math.floor(options.maxAgeSeconds))}`);
  }
  return parts.join('; ');
}

export function appendSetCookie(res: ServerResponse, serializedCookie: string): void {
  const existing = res.getHeader('Set-Cookie');
  if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, serializedCookie]);
    return;
  }
  if (typeof existing === 'string') {
    res.setHeader('Set-Cookie', [existing, serializedCookie]);
    return;
  }
  res.setHeader('Set-Cookie', serializedCookie);
}

export function extractBearerToken(req: IncomingMessage): string | null | undefined {
  const header = req.headers.authorization;
  if (header === undefined) {
    return undefined;
  }
  const match = header.trim().match(/^Bearer\s+(\S+)$/i);
  return match?.[1] ?? null;
}

export function extractVerifiedSessionId(
  req: IncomingMessage,
  cookieSigner: CookieSigner
): string | null {
  const bearerToken = extractBearerToken(req);
  if (bearerToken !== undefined) {
    if (!bearerToken) {
      return null;
    }
    return cookieSigner.verify(bearerToken);
  }
  const cookies = parseCookies(req.headers.cookie);
  const signedCookie = cookies[SESSION_COOKIE_NAME];
  if (!signedCookie) {
    return null;
  }
  return cookieSigner.verify(signedCookie);
}
