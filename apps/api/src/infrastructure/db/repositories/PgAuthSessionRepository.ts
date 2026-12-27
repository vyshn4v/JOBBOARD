import type { Pool } from 'pg';
import type { AuthSession } from '../../../domain/entities/AuthSession.js';
import type {
  ActiveSessionWithUser,
  AuthSessionRepository,
  CreateAuthSessionParams
} from '../../../domain/repositories/AuthSessionRepository.js';
import { isUuid, requirePool } from '../pool.js';

interface AuthSessionRow {
  id: string;
  user_id: string;
  encrypted_access_token: string;
  encrypted_refresh_token: string | null;
  access_token_expires_at: Date;
  created_at: Date;
  expires_at: Date;
}

interface AuthSessionUserRow {
  session_id: string;
  user_id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  drive_folder_id: string | null;
  user_created_at: Date;
  user_updated_at: Date;
}

function mapAuthSessionRow(row: AuthSessionRow): AuthSession {
  return {
    id: row.id,
    userId: row.user_id,
    encryptedAccessToken: row.encrypted_access_token,
    encryptedRefreshToken: row.encrypted_refresh_token,
    accessTokenExpiresAt: row.access_token_expires_at,
    createdAt: row.created_at,
    expiresAt: row.expires_at
  };
}

export class PgAuthSessionRepository implements AuthSessionRepository {
  constructor(private readonly pool: Pool | null) {}

  async create(params: CreateAuthSessionParams): Promise<AuthSession> {
    const db = requirePool(this.pool);
    const result = await db.query<AuthSessionRow>(
      `INSERT INTO auth_sessions (
         user_id,
         encrypted_access_token,
         encrypted_refresh_token,
         access_token_expires_at,
         expires_at
       )
       VALUES ($1, $2, $3, $4, $5)
       RETURNING
         id,
         user_id,
         encrypted_access_token,
         encrypted_refresh_token,
         access_token_expires_at,
         created_at,
         expires_at`,
      [
        params.userId,
        params.encryptedAccessToken,
        params.encryptedRefreshToken,
        params.accessTokenExpiresAt,
        params.expiresAt
      ]
    );
    const row = result.rows[0];
    if (!row) {
      throw new Error('Failed to persist auth session.');
    }
    return mapAuthSessionRow(row);
  }

  async findActiveById(sessionId: string): Promise<AuthSession | null> {
    if (!isUuid(sessionId)) {
      return null;
    }
    const db = requirePool(this.pool);
    const result = await db.query<AuthSessionRow>(
      `SELECT
         id,
         user_id,
         encrypted_access_token,
         encrypted_refresh_token,
         access_token_expires_at,
         created_at,
         expires_at
       FROM auth_sessions
       WHERE id = $1 AND expires_at > NOW()
       LIMIT 1`,
      [sessionId]
    );
    const row = result.rows[0];
    return row ? mapAuthSessionRow(row) : null;
  }

  async findActiveSessionWithUser(sessionId: string): Promise<ActiveSessionWithUser | null> {
    if (!isUuid(sessionId)) {
      return null;
    }
    const db = requirePool(this.pool);
    const result = await db.query<AuthSessionUserRow>(
      `SELECT
         s.id AS session_id,
         u.id AS user_id,
         u.email,
         u.full_name,
         u.avatar_url,
         u.drive_folder_id,
         u.created_at AS user_created_at,
         u.updated_at AS user_updated_at
       FROM auth_sessions s
       INNER JOIN users u ON u.id = s.user_id
       WHERE s.id = $1 AND s.expires_at > NOW()
       LIMIT 1`,
      [sessionId]
    );
    const row = result.rows[0];
    if (!row) {
      return null;
    }
    return {
      sessionId: row.session_id,
      user: {
        id: row.user_id,
        email: row.email,
        fullName: row.full_name,
        avatarUrl: row.avatar_url,
        driveFolderId: row.drive_folder_id,
        createdAt: row.user_created_at,
        updatedAt: row.user_updated_at
      }
    };
  }

  async updateAccessToken(
    sessionId: string,
    encryptedAccessToken: string,
    accessTokenExpiresAt: Date
  ): Promise<void> {
    if (!isUuid(sessionId)) {
      return;
    }
    const db = requirePool(this.pool);
    await db.query(
      `UPDATE auth_sessions
       SET encrypted_access_token = $2, access_token_expires_at = $3
       WHERE id = $1`,
      [sessionId, encryptedAccessToken, accessTokenExpiresAt]
    );
  }

  async deleteById(sessionId: string): Promise<void> {
    if (!isUuid(sessionId)) {
      return;
    }
    const db = requirePool(this.pool);
    await db.query(`DELETE FROM auth_sessions WHERE id = $1`, [sessionId]);
  }
}
