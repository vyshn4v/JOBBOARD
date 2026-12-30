import { Pool, type PoolClient } from 'pg';
import { DomainError } from '../../domain/errors/DomainError.js';
import type { DatabaseConnectivity, DatabaseHealthPort } from '../../domain/services/DatabaseHealthPort.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

export function requirePool(pool: Pool | null): Pool {
  if (!pool) {
    throw new DomainError('EXTERNAL_SERVICE', 'DATABASE_URL is not configured.');
  }
  return pool;
}

export function createPgPool(databaseUrl: string): Pool {
  return new Pool({
    connectionString: databaseUrl,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000
  });
}

export async function withTransaction<T>(
  pool: Pick<Pool, 'connect'>,
  action: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await action(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export class PgDatabaseHealthAdapter implements DatabaseHealthPort {
  constructor(private readonly pool: Pool | null) {}

  async checkConnectivity(): Promise<DatabaseConnectivity> {
    if (!this.pool) {
      return 'not_configured';
    }
    try {
      await this.pool.query('SELECT 1');
      return 'connected';
    } catch {
      return 'error';
    }
  }
}

export type PgQueryable = Pick<Pool, 'query'> | Pick<PoolClient, 'query'>;

interface PgErrorShape {
  code?: unknown;
  constraint?: unknown;
}

export function throwMappedPgError(
  error: unknown,
  conflictMessage: string,
  conflictMessagesByConstraint?: Record<string, string>
): never {
  if (error instanceof DomainError) {
    throw error;
  }
  const pgCode =
    typeof error === 'object' && error !== null ? (error as PgErrorShape).code : undefined;
  const constraint =
    typeof error === 'object' && error !== null ? (error as PgErrorShape).constraint : undefined;

  if (pgCode === '23505') {
    const specificMessage =
      typeof constraint === 'string' && conflictMessagesByConstraint
        ? conflictMessagesByConstraint[constraint]
        : undefined;
    throw new DomainError('CONFLICT', specificMessage ?? conflictMessage);
  }
  if (pgCode === '23503') {
    throw new DomainError('VALIDATION', 'Referenced record does not exist.');
  }
  if (pgCode === '22P02' || pgCode === '23514') {
    throw new DomainError('VALIDATION', 'Invalid input value or constraint violation.');
  }
  throw error;
}
