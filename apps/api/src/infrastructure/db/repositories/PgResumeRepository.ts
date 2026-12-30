import type { PaginatedResponseDto, PaginationParams, ResumeDto } from '@jobboard/shared';
import type { Pool } from 'pg';
import type {
  CreateResumeRecordInput,
  ResumeListFilters,
  ResumeRepository,
  ResumeSort
} from '../../../domain/repositories/ResumeRepository.js';
import { isUuid, requirePool } from '../pool.js';
import { computePagination, mapResumeRow, type ResumeRowLike } from './pgRowMappers.js';

const RESUME_SELECT_COLUMNS = `
  r.id,
  r.title,
  r.version,
  r.file_name,
  r.mime_type,
  r.file_size_bytes,
  r.drive_file_id,
  r.drive_url,
  r.archived_at,
  r.created_at,
  (
    SELECT COUNT(*)::int
    FROM job_applications j
    WHERE j.resume_id = r.id AND j.user_id = r.user_id AND j.is_draft = FALSE
  ) AS application_count
`;

function buildResumeWhere(
  userId: string,
  filters?: ResumeListFilters
): { whereClause: string; params: unknown[]; isArchived: boolean } {
  const params: unknown[] = [userId];
  const isArchived = filters?.archived === true;
  const whereParts = [
    'r.user_id = $1',
    isArchived ? 'r.archived_at IS NOT NULL' : 'r.archived_at IS NULL'
  ];

  if (filters?.query && filters.query.trim().length > 0) {
    params.push(`%${filters.query.trim()}%`);
    const idx = params.length;
    whereParts.push(
      `(r.title ILIKE $${idx} OR r.file_name ILIKE $${idx} OR ('v' || r.version::text) ILIKE $${idx})`
    );
  }

  return { whereClause: whereParts.join(' AND '), params, isArchived };
}

function getResumeOrderBy(sort: ResumeSort | undefined, isArchived: boolean): string {
  if (sort === 'title') {
    return 'ORDER BY LOWER(r.title) ASC, r.version DESC, r.id DESC';
  }
  if (sort === 'version') {
    return 'ORDER BY r.version DESC, r.created_at DESC, r.id DESC';
  }
  if (sort === 'apps') {
    return 'ORDER BY application_count DESC, r.created_at DESC, r.id DESC';
  }
  if (isArchived) {
    return 'ORDER BY r.archived_at DESC, r.created_at DESC, r.id DESC';
  }
  return 'ORDER BY r.created_at DESC, r.version DESC, r.id DESC';
}

export class PgResumeRepository implements ResumeRepository {
  constructor(private readonly pool: Pool | null) {}

  async listByUser(userId: string, filters?: ResumeListFilters): Promise<ResumeDto[]> {
    if (!isUuid(userId)) {
      return [];
    }
    const db = requirePool(this.pool);
    const { whereClause, params, isArchived } = buildResumeWhere(userId, filters);

    const result = await db.query<ResumeRowLike>(
      `SELECT ${RESUME_SELECT_COLUMNS}
       FROM resumes r
       WHERE ${whereClause}
       ${getResumeOrderBy(filters?.sort, isArchived)}`,
      params
    );
    return result.rows.map(mapResumeRow);
  }

  async listPageByUser(
    userId: string,
    filters: ResumeListFilters,
    pagination: PaginationParams
  ): Promise<PaginatedResponseDto<ResumeDto>> {
    if (!isUuid(userId)) {
      return {
        items: [],
        total: 0,
        page: 1,
        limit: pagination.limit,
        totalPages: 1
      };
    }

    const db = requirePool(this.pool);
    const { whereClause, params, isArchived } = buildResumeWhere(userId, filters);
    const countResult = await db.query<{ total_count: number }>(
      `SELECT COUNT(*)::int AS total_count
       FROM resumes r
       WHERE ${whereClause}`,
      params
    );
    const meta = computePagination(
      Number(countResult.rows[0]?.total_count ?? 0),
      pagination.page,
      pagination.limit
    );
    const pageParams = [...params, meta.limit, meta.offset];
    const limitIdx = params.length + 1;
    const offsetIdx = params.length + 2;

    const result = await db.query<ResumeRowLike>(
      `SELECT ${RESUME_SELECT_COLUMNS}
       FROM resumes r
       WHERE ${whereClause}
       ${getResumeOrderBy(filters.sort, isArchived)}
       LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
      pageParams
    );

    return {
      items: result.rows.map(mapResumeRow),
      total: meta.total,
      page: meta.page,
      limit: meta.limit,
      totalPages: meta.totalPages
    };
  }

  async findById(userId: string, resumeId: string): Promise<ResumeDto | null> {
    if (!isUuid(userId) || !isUuid(resumeId)) {
      return null;
    }
    const db = requirePool(this.pool);
    const result = await db.query<ResumeRowLike>(
      `SELECT ${RESUME_SELECT_COLUMNS}
       FROM resumes r
       WHERE r.id = $1 AND r.user_id = $2
       LIMIT 1`,
      [resumeId, userId]
    );
    const row = result.rows[0];
    return row ? mapResumeRow(row) : null;
  }

  async getMaxVersionByBaseFileName(userId: string, baseFileName: string): Promise<number> {
    if (!isUuid(userId)) {
      return 0;
    }
    const db = requirePool(this.pool);
    const result = await db.query<{ max_version: number }>(
      `SELECT COALESCE(MAX(version), 0)::int AS max_version
       FROM resumes
       WHERE user_id = $1 AND LOWER(base_file_name) = LOWER($2)`,
      [userId, baseFileName]
    );
    return Number(result.rows[0]?.max_version ?? 0);
  }

  async create(userId: string, input: CreateResumeRecordInput): Promise<ResumeDto> {
    const db = requirePool(this.pool);
    const result = await db.query<ResumeRowLike>(
      `INSERT INTO resumes (
         user_id,
         title,
         version,
         base_file_name,
         file_name,
         mime_type,
         file_size_bytes,
         drive_file_id,
         drive_url
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING
         id,
         title,
         version,
         file_name,
         mime_type,
         file_size_bytes,
         drive_file_id,
         drive_url,
         archived_at,
         created_at,
         0::int AS application_count`,
      [
        userId,
        input.title,
        input.version,
        input.baseFileName,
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

  async setArchived(
    userId: string,
    resumeId: string,
    archived: boolean
  ): Promise<ResumeDto | null> {
    if (!isUuid(userId) || !isUuid(resumeId)) {
      return null;
    }
    const db = requirePool(this.pool);
    const result = await db.query<{ id: string }>(
      `UPDATE resumes
       SET archived_at = CASE WHEN $3 THEN COALESCE(archived_at, NOW()) ELSE NULL END
       WHERE id = $1 AND user_id = $2
       RETURNING id`,
      [resumeId, userId, archived]
    );
    if (result.rows.length === 0) {
      return null;
    }
    return this.findById(userId, resumeId);
  }
}
