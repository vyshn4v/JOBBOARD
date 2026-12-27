import type {
  CreateHrContactInput,
  HrContactDto,
  PaginatedResponseDto,
  PaginationParams,
  UpdateHrContactInput
} from '@jobboard/shared';
import type { Pool } from 'pg';
import { DomainError } from '../../../domain/errors/DomainError.js';
import type { HrListFilters, HrRepository } from '../../../domain/repositories/HrRepository.js';
import {
  isUuid,
  requirePool,
  throwMappedPgError,
  withTransaction,
  type PgQueryable
} from '../pool.js';
import { computePagination, toIsoString } from './pgRowMappers.js';

interface HrContactRow {
  id: string;
  company_id: string | null;
  company_name: string | null;
  full_name: string;
  email: string | null;
  phone: string | null;
  linkedin_url: string | null;
  role_title: string | null;
  notes: string | null;
  application_count: number;
  archived_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

const HR_SELECT_SQL = `
  SELECT
    h.id,
    h.company_id,
    c.name AS company_name,
    h.full_name,
    h.email,
    h.phone,
    h.linkedin_url,
    h.role_title,
    h.notes,
    (
      SELECT COUNT(*)::int
      FROM job_application_hrs jah
      WHERE jah.hr_contact_id = h.id
    ) AS application_count,
    h.archived_at,
    h.created_at,
    h.updated_at
  FROM hr_contacts h
  LEFT JOIN companies c ON c.id = h.company_id AND c.user_id = h.user_id
`;

function mapHrRow(row: HrContactRow): HrContactDto {
  return {
    id: row.id,
    companyId: row.company_id,
    companyName: row.company_name,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    linkedinUrl: row.linkedin_url,
    roleTitle: row.role_title,
    notes: row.notes,
    applicationCount: Number(row.application_count ?? 0),
    archivedAt: row.archived_at ? toIsoString(row.archived_at) : null,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at)
  };
}

async function queryHrById(
  db: PgQueryable,
  userId: string,
  hrId: string
): Promise<HrContactDto | null> {
  if (!isUuid(userId) || !isUuid(hrId)) {
    return null;
  }
  const result = await db.query<HrContactRow>(
    `${HR_SELECT_SQL}
     WHERE h.user_id = $1 AND h.id = $2
     LIMIT 1`,
    [userId, hrId]
  );
  const row = result.rows[0];
  return row ? mapHrRow(row) : null;
}

async function verifyCompanyOwnership(
  db: PgQueryable,
  userId: string,
  companyId: string | null | undefined
): Promise<void> {
  if (companyId === undefined || companyId === null) {
    return;
  }
  if (!isUuid(companyId)) {
    throw new DomainError('NOT_FOUND', 'Selected company not found.');
  }
  const check = await db.query<{ id: string }>(
    `SELECT id FROM companies WHERE id = $1 AND user_id = $2 LIMIT 1`,
    [companyId, userId]
  );
  if (check.rows.length === 0) {
    throw new DomainError('NOT_FOUND', 'Selected company not found.');
  }
}

function buildHrWhere(
  userId: string,
  filters?: HrListFilters
): { whereClause: string; params: unknown[]; isArchived: boolean } {
  const params: unknown[] = [userId];
  const isArchived = filters?.archived === true;
  const whereParts = [
    'h.user_id = $1',
    isArchived ? 'h.archived_at IS NOT NULL' : 'h.archived_at IS NULL'
  ];

  if (filters?.companyId !== undefined) {
    params.push(filters.companyId);
    whereParts.push(`h.company_id = $${params.length}`);
  }

  if (filters?.query && filters.query.trim().length > 0) {
    params.push(`%${filters.query.trim()}%`);
    const idx = params.length;
    whereParts.push(
      `(h.full_name ILIKE $${idx} OR COALESCE(h.email, '') ILIKE $${idx} OR COALESCE(h.role_title, '') ILIKE $${idx} OR COALESCE(c.name, '') ILIKE $${idx})`
    );
  }

  return { whereClause: whereParts.join(' AND '), params, isArchived };
}

function getHrOrderBy(isArchived: boolean): string {
  return isArchived
    ? 'ORDER BY h.archived_at DESC, h.full_name ASC, h.created_at DESC, h.id ASC'
    : 'ORDER BY h.full_name ASC, h.created_at DESC, h.id ASC';
}

export class PgHrRepository implements HrRepository {
  constructor(private readonly pool: Pool | null) {}

  async listByUser(
    userId: string,
    filters?: HrListFilters
  ): Promise<HrContactDto[]> {
    if (!isUuid(userId)) {
      return [];
    }
    if (filters?.companyId !== undefined && !isUuid(filters.companyId)) {
      return [];
    }

    const db = requirePool(this.pool);
    const { whereClause, params, isArchived } = buildHrWhere(userId, filters);

    const result = await db.query<HrContactRow>(
      `${HR_SELECT_SQL}
       WHERE ${whereClause}
       ${getHrOrderBy(isArchived)}`,
      params
    );

    return result.rows.map(mapHrRow);
  }

  async listPageByUser(
    userId: string,
    filters: HrListFilters,
    pagination: PaginationParams
  ): Promise<PaginatedResponseDto<HrContactDto>> {
    if (!isUuid(userId) || (filters.companyId !== undefined && !isUuid(filters.companyId))) {
      return {
        items: [],
        total: 0,
        page: 1,
        limit: pagination.limit,
        totalPages: 1
      };
    }

    const db = requirePool(this.pool);
    const { whereClause, params, isArchived } = buildHrWhere(userId, filters);
    const countResult = await db.query<{ total_count: number }>(
      `SELECT COUNT(*)::int AS total_count
       FROM hr_contacts h
       LEFT JOIN companies c ON c.id = h.company_id AND c.user_id = h.user_id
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

    const result = await db.query<HrContactRow>(
      `${HR_SELECT_SQL}
       WHERE ${whereClause}
       ${getHrOrderBy(isArchived)}
       LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
      pageParams
    );

    return {
      items: result.rows.map(mapHrRow),
      total: meta.total,
      page: meta.page,
      limit: meta.limit,
      totalPages: meta.totalPages
    };
  }

  async findById(userId: string, hrId: string): Promise<HrContactDto | null> {
    const db = requirePool(this.pool);
    return queryHrById(db, userId, hrId);
  }

  async create(userId: string, input: CreateHrContactInput): Promise<HrContactDto> {
    const db = requirePool(this.pool);
    try {
      await verifyCompanyOwnership(db, userId, input.companyId);
      const inserted = await db.query<{ id: string }>(
        `INSERT INTO hr_contacts (
           user_id,
           company_id,
           full_name,
           email,
           phone,
           linkedin_url,
           role_title,
           notes
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id`,
        [
          userId,
          input.companyId ?? null,
          input.fullName,
          input.email ?? null,
          input.phone ?? null,
          input.linkedinUrl ?? null,
          input.roleTitle ?? null,
          input.notes ?? null
        ]
      );
      const insertedId = inserted.rows[0]?.id;
      if (!insertedId) {
        throw new Error('Failed to create HR contact.');
      }
      const created = await queryHrById(db, userId, insertedId);
      if (!created) {
        throw new Error('Created HR contact could not be loaded.');
      }
      return created;
    } catch (error) {
      throwMappedPgError(error, 'An HR contact with this email already exists.');
    }
  }

  async update(
    userId: string,
    hrId: string,
    input: UpdateHrContactInput
  ): Promise<HrContactDto | null> {
    if (!isUuid(hrId)) {
      return null;
    }
    const db = requirePool(this.pool);
    try {
      await verifyCompanyOwnership(db, userId, input.companyId);

      const setParts: string[] = [];
      const params: unknown[] = [userId, hrId];

      if (input.companyId !== undefined) {
        params.push(input.companyId);
        setParts.push(`company_id = $${params.length}`);
      }
      if (input.fullName !== undefined) {
        params.push(input.fullName);
        setParts.push(`full_name = $${params.length}`);
      }
      if (input.email !== undefined) {
        params.push(input.email);
        setParts.push(`email = $${params.length}`);
      }
      if (input.phone !== undefined) {
        params.push(input.phone);
        setParts.push(`phone = $${params.length}`);
      }
      if (input.linkedinUrl !== undefined) {
        params.push(input.linkedinUrl);
        setParts.push(`linkedin_url = $${params.length}`);
      }
      if (input.roleTitle !== undefined) {
        params.push(input.roleTitle);
        setParts.push(`role_title = $${params.length}`);
      }
      if (input.notes !== undefined) {
        params.push(input.notes);
        setParts.push(`notes = $${params.length}`);
      }

      if (setParts.length === 0) {
        return queryHrById(db, userId, hrId);
      }

      setParts.push('updated_at = NOW()');

      const updateRes = await db.query<{ id: string }>(
        `UPDATE hr_contacts
         SET ${setParts.join(', ')}
         WHERE user_id = $1 AND id = $2
         RETURNING id`,
        params
      );
      if (updateRes.rows.length === 0) {
        return null;
      }
      return queryHrById(db, userId, hrId);
    } catch (error) {
      throwMappedPgError(error, 'An HR contact with this email already exists.');
    }
  }

  async setArchived(
    userId: string,
    hrId: string,
    archived: boolean
  ): Promise<HrContactDto | null> {
    if (!isUuid(userId) || !isUuid(hrId)) {
      return null;
    }
    const db = requirePool(this.pool);
    return withTransaction(db, async (client) => {
      const updated = await client.query<{ id: string }>(
        `UPDATE hr_contacts
         SET
           archived_at = CASE
             WHEN $3::boolean THEN COALESCE(archived_at, NOW())
             ELSE NULL
           END,
           updated_at = NOW()
         WHERE id = $1 AND user_id = $2
         RETURNING id`,
        [hrId, userId, archived]
      );
      if ((updated.rowCount ?? 0) === 0) {
        return null;
      }
      return queryHrById(client, userId, hrId);
    });
  }
}
