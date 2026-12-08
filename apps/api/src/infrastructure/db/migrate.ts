import fs from 'node:fs';
import path from 'node:path';
import type { Pool, PoolClient } from 'pg';
import { loadEnv } from '../config/env.js';
import { createPgPool, withTransaction } from './pool.js';

export interface MigrationQueryResult {
  rows: Array<{ name: string }>;
}

export interface MigrationPool {
  query(sql: string, params?: unknown[]): Promise<MigrationQueryResult>;
  connect(): Promise<PoolClient>;
}

export async function runMigrations(
  pool: MigrationPool,
  migrationsDir: string
): Promise<string[]> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  const appliedResult = await pool.query('SELECT name FROM schema_migrations ORDER BY name ASC');
  const applied = new Set(appliedResult.rows.map((row) => row.name));

  const files = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort((a, b) => a.localeCompare(b));

  const newlyApplied: string[] = [];

  for (const file of files) {
    if (applied.has(file)) {
      continue;
    }

    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    await withTransaction(pool as unknown as Pick<Pool, 'connect'>, async (client) => {
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
    });
    newlyApplied.push(file);
  }

  return newlyApplied;
}

function resolveMigrationsDir(): string {
  const distDir = path.resolve(import.meta.dirname, 'migrations');
  if (fs.existsSync(distDir)) {
    return distDir;
  }
  return path.resolve(process.cwd(), 'src/infrastructure/db/migrations');
}

async function runCli(): Promise<void> {
  const env = loadEnv();
  if (!env.databaseUrl) {
    throw new Error('DATABASE_URL must be configured before running migrations.');
  }

  const pool = createPgPool(env.databaseUrl);
  try {
    const applied = await runMigrations(pool as unknown as MigrationPool, resolveMigrationsDir());
    if (applied.length === 0) {
      process.stdout.write('No pending migrations.\n');
    } else {
      process.stdout.write(`Applied migrations: ${applied.join(', ')}\n`);
    }
  } finally {
    await pool.end();
  }
}

if (import.meta.url === new URL(`file://${process.argv[1]}`).href || process.argv[1]?.endsWith('migrate.js')) {
  runCli().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`Migration failed: ${message}\n`);
    process.exit(1);
  });
}
