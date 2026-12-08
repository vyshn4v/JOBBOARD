import type { IncomingMessage } from 'node:http';
import { DomainError } from '../../domain/errors/DomainError.js';

const DEFAULT_MAX_BODY_BYTES = 64 * 1024;

export async function readJsonBody<T>(
  req: IncomingMessage,
  maxBytes = DEFAULT_MAX_BODY_BYTES
): Promise<T> {
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    const bufferChunk = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += bufferChunk.length;
    if (totalBytes > maxBytes) {
      throw new DomainError('VALIDATION', 'Request payload exceeds size limit.');
    }
    chunks.push(bufferChunk);
  }

  const rawBody = Buffer.concat(chunks).toString('utf8').trim();
  if (rawBody.length === 0) {
    throw new DomainError('VALIDATION', 'Request body is required.');
  }

  try {
    const parsed: unknown = JSON.parse(rawBody);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new DomainError('VALIDATION', 'Request body must be a JSON object.');
    }
    return parsed as T;
  } catch (error) {
    if (error instanceof DomainError) {
      throw error;
    }
    throw new DomainError('VALIDATION', 'Invalid JSON request body.');
  }
}
