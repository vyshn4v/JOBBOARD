import type { CreateResumeInput, ResumeDto } from '@jobboard/shared';
import type { Pool } from 'pg';
import type { ResumeRepository } from '../../../domain/repositories/ResumeRepository.js';
import { isUuid, requirePool } from '../pool.js';
import { mapResumeRow, type ResumeRowLike } from './pgRowMappers.js';

export class PgResumeRepository implements ResumeRepository {
  constructor(private readonly pool: Pool | null) {}

  async listByUser(userId: string): Promise<ResumeDto[]> {
    if (!isUuid(userId)) {
      return [];
    }
    const db = requirePool(this.pool);
    const result = await db.query<ResumeRowLike>(
      `SELECT
         id,
         title,
         file_name,
         mime_type,
         file_size_bytes,
         drive_file_id,
         drive_url,
         created_at
       FROM resumes
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [userId]
    );
    return result.rows.map(mapResumeRow);
  }

  async findById(userId: string, resumeId: string): Promise<ResumeDto | null> {
    if (!isUuid(userId) || !isUuid(resumeId)) {
      return null;
    }
    const db = requirePool(this.pool);
    const result = await db.query<ResumeRowLike>(
      `SELECT
         id,
         title,
         file_name,
         mime_type,
         file_size_bytes,
         drive_file_id,
         drive_url,
         created_at
       FROM resumes
       WHERE id = $1 AND user_id = $2
       LIMIT 1`,
      [resumeId, userId]
    );
    const row = result.rows[0];
    return row ? mapResumeRow(row) : null;
  }

  async create(
    userId: string,
    input: Required<
      Pick<CreateResumeInput, 'title' | 'fileName' | 'mimeType' | 'fileSizeBytes' | 'driveUrl'>
    > & { driveFileId: string | null }
  ): Promise<ResumeDto> {
    const db = requirePool(this.pool);
    const result = await db.query<ResumeRowLike>(
      `INSERT INTO resumes (
         user_id,
         title,
         file_name,
         mime_type,
         file_size_bytes,
         drive_file_id,
         drive_url
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING
         id,
         title,
         file_name,
         mime_type,
         file_size_bytes,
         drive_file_id,
         drive_url,
         created_at`,
      [
        userId,
        input.title,
        input.fileName,
        input.mimeType,
        input.fileSizeBytes,
        input.driveFileId,
        input.driveUrl
      ]
    );
    const row = result.rows[0];
    if (!row) {
      throw new Error('Failed to create resume record.');
    }
    return mapResumeRow(row);
  }
}
