import type { IncomingMessage, ServerResponse } from 'node:http';
import { DomainError } from '../../domain/errors/DomainError.js';

export interface AuthenticatedUserContext {
  sessionId: string;
  userId: string;
  email: string;
  authMethod?: 'session' | 'muse_api_key';
}

export interface HttpContext {
  req: IncomingMessage;
  res: ServerResponse;
  url: URL;
  params: Record<string, string>;
  auth: AuthenticatedUserContext | null;
}

export function requireAuthContext(ctx: HttpContext): AuthenticatedUserContext {
  if (!ctx.auth) {
    throw new DomainError('UNAUTHORIZED', 'Authentication required.');
  }
  return ctx.auth;
}

export function requireRouteParam(ctx: HttpContext, paramName: string): string {
  const value = ctx.params[paramName];
  if (!value || value.trim().length === 0) {
    throw new DomainError('VALIDATION', `Missing route parameter: ${paramName}`);
  }
  return value;
}

export function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

export function sendRedirect(res: ServerResponse, location: string, statusCode = 302): void {
  res.writeHead(statusCode, {
    Location: location
  });
  res.end();
}
