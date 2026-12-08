import type { Pool } from 'pg';
import type { User } from '../../../domain/entities/User.js';
import type { UpsertUserParams, UserRepository } from '../../../domain/repositories/UserRepository.js';
import { isUuid, requirePool } from '../pool.js';

interface UserRow {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  drive_folder_id: string | null;
  created_at: Date;
  updated_at: Date;
}

function mapUserRow(row: UserRow): User {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    avatarUrl: row.avatar_url,
    driveFolderId: row.drive_folder_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export class PgUserRepository implements UserRepository {
  constructor(private readonly pool: Pool | null) {}

  async findById(userId: string): Promise<User | null> {
    if (!isUuid(userId)) {
      return null;
    }
    const db = requirePool(this.pool);
    const result = await db.query<UserRow>(
      `SELECT id, email, full_name, avatar_url, drive_folder_id, created_at, updated_at
       FROM users
       WHERE id = $1
       LIMIT 1`,
      [userId]
    );
    const row = result.rows[0];
    return row ? mapUserRow(row) : null;
  }

  async findByEmail(email: string): Promise<User | null> {
    const db = requirePool(this.pool);
    const result = await db.query<UserRow>(
      `SELECT id, email, full_name, avatar_url, drive_folder_id, created_at, updated_at
       FROM users
       WHERE LOWER(email) = LOWER($1)
       LIMIT 1`,
      [email.trim()]
    );
    const row = result.rows[0];
    return row ? mapUserRow(row) : null;
  }

  async upsertByEmail(params: UpsertUserParams): Promise<User> {
    const db = requirePool(this.pool);
    const normalizedEmail = params.email.trim().toLowerCase();
    const result = await db.query<UserRow>(
      `INSERT INTO users (email, full_name, avatar_url)
       VALUES ($1, $2, $3)
       ON CONFLICT (LOWER(email)) DO UPDATE
       SET
         full_name = COALESCE(EXCLUDED.full_name, users.full_name),
         avatar_url = COALESCE(EXCLUDED.avatar_url, users.avatar_url),
         updated_at = NOW()
       RETURNING id, email, full_name, avatar_url, drive_folder_id, created_at, updated_at`,
      [normalizedEmail, params.fullName, params.avatarUrl]
    );
    const row = result.rows[0];
    if (!row) {
      throw new Error('Failed to upsert user record.');
    }
    return mapUserRow(row);
  }

  async updateDriveFolderId(userId: string, driveFolderId: string): Promise<void> {
    if (!isUuid(userId)) {
      return;
    }
    const db = requirePool(this.pool);
    await db.query(
      `UPDATE users
       SET drive_folder_id = $2, updated_at = NOW()
       WHERE id = $1`,
      [userId, driveFolderId]
    );
  }
}
