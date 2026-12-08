import type { CompanyDto, CreateCompanyInput, UpdateCompanyInput } from '@jobboard/shared';
import type { Pool } from 'pg';
import type { CompanyRepository } from '../../../domain/repositories/CompanyRepository.js';
import {
  isUuid,
  requirePool,
  throwMappedPgError,
  withTransaction,
  type PgQueryable
} from '../pool.js';
import { mapWebsiteRow, toIsoString, type WebsiteRowLike } from './pgRowMappers.js';

interface CompanyDtoRow {
  id: string;
  name: string;
  industry: string | null;
  location: string | null;
  notes: string | null;
  archived_at: Date | null;
  created_at: Date;
  updated_at: Date;
  websites: WebsiteRowLike[];
  hr_count: number;
  application_count: number;
}

const COMPANY_SELECT_SQL = `
  SELECT
    c.id,
    c.name,
    c.industry,
    c.location,
    c.notes,
    c.archived_at,
    c.created_at,
    c.updated_at,
    COALESCE(
      (
        SELECT json_agg(
          json_build_object(
            'id', w.id,
            'companyId', w.company_id,
            'url', w.url,
            'label', w.label,
            'isPrimary', w.is_primary,
            'createdAt', w.created_at
          )
          ORDER BY w.is_primary DESC, w.created_at ASC
        )
        FROM company_websites w
        WHERE w.company_id = c.id AND w.user_id = c.user_id
      ),
      '[]'::json
    ) AS websites,
    (
      SELECT COUNT(*)::int
      FROM hr_contacts h
      WHERE h.company_id = c.id AND h.user_id = c.user_id AND h.archived_at IS NULL
    ) AS hr_count,
    (
      SELECT COUNT(*)::int
      FROM job_applications j
      WHERE j.company_id = c.id AND j.user_id = c.user_id
    ) AS application_count
  FROM companies c
`;

function mapCompanyRow(row: CompanyDtoRow): CompanyDto {
  return {
    id: row.id,
    name: row.name,
    industry: row.industry,
    location: row.location,
    notes: row.notes,
    websites: Array.isArray(row.websites) ? row.websites.map(mapWebsiteRow) : [],
    hrCount: Number(row.hr_count ?? 0),
    applicationCount: Number(row.application_count ?? 0),
    archivedAt: row.archived_at ? toIsoString(row.archived_at) : null,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at)
  };
}

async function queryCompanyById(
  db: PgQueryable,
  userId: string,
  companyId: string
): Promise<CompanyDto | null> {
  if (!isUuid(userId) || !isUuid(companyId)) {
    return null;
  }
  const result = await db.query<CompanyDtoRow>(
    `${COMPANY_SELECT_SQL}
     WHERE c.user_id = $1 AND c.id = $2
     LIMIT 1`,
    [userId, companyId]
  );
  const row = result.rows[0];
  return row ? mapCompanyRow(row) : null;
}

export class PgCompanyRepository implements CompanyRepository {
  constructor(private readonly pool: Pool | null) {}

  async listByUser(
    userId: string,
    filters?: { query?: string; archived?: boolean }
  ): Promise<CompanyDto[]> {
    if (!isUuid(userId)) {
      return [];
    }
    const db = requirePool(this.pool);
    const params: unknown[] = [userId];
    const isArchived = filters?.archived === true;
    const whereParts = [
      'c.user_id = $1',
      isArchived ? 'c.archived_at IS NOT NULL' : 'c.archived_at IS NULL'
    ];

    if (filters?.query && filters.query.trim().length > 0) {
      params.push(`%${filters.query.trim()}%`);
      const idx = params.length;
      whereParts.push(
        `(c.name ILIKE $${idx} OR COALESCE(c.industry, '') ILIKE $${idx} OR COALESCE(c.location, '') ILIKE $${idx})`
      );
    }

    const orderBy = isArchived
      ? 'ORDER BY c.archived_at DESC, c.name ASC, c.created_at DESC'
      : 'ORDER BY c.name ASC, c.created_at DESC';

    const result = await db.query<CompanyDtoRow>(
      `${COMPANY_SELECT_SQL}
       WHERE ${whereParts.join(' AND ')}
       ${orderBy}`,
      params
    );

    return result.rows.map(mapCompanyRow);
  }

  async findById(userId: string, companyId: string): Promise<CompanyDto | null> {
    const db = requirePool(this.pool);
    return queryCompanyById(db, userId, companyId);
  }

  async create(userId: string, input: CreateCompanyInput): Promise<CompanyDto> {
    const db = requirePool(this.pool);
    try {
      return await withTransaction(db, async (client) => {
        const companyRes = await client.query<{ id: string }>(
          `INSERT INTO companies (user_id, name, industry, location, notes)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id`,
          [
            userId,
            input.name,
            input.industry ?? null,
            input.location ?? null,
            input.notes ?? null
          ]
        );
        const insertedId = companyRes.rows[0]?.id;
        if (!insertedId) {
          throw new Error('Failed to create company.');
        }

        if (input.websiteUrl && input.websiteUrl.trim().length > 0) {
          await client.query(
            `INSERT INTO company_websites (user_id, company_id, url, label, is_primary)
             VALUES ($1, $2, $3, $4, TRUE)`,
            [userId, insertedId, input.websiteUrl.trim(), input.websiteLabel ?? 'main']
          );
        }

        const created = await queryCompanyById(client, userId, insertedId);
        if (!created) {
          throw new Error('Created company could not be loaded.');
        }
        return created;
      });
    } catch (error) {
      throwMappedPgError(error, 'A company with this name already exists.');
    }
  }

  async update(
    userId: string,
    companyId: string,
    input: UpdateCompanyInput
  ): Promise<CompanyDto | null> {
    if (!isUuid(companyId)) {
      return null;
    }
    const db = requirePool(this.pool);
    const setParts: string[] = [];
    const params: unknown[] = [userId, companyId];

    if (input.name !== undefined) {
      params.push(input.name);
      setParts.push(`name = $${params.length}`);
    }
    if (input.industry !== undefined) {
      params.push(input.industry);
      setParts.push(`industry = $${params.length}`);
    }
    if (input.location !== undefined) {
      params.push(input.location);
      setParts.push(`location = $${params.length}`);
    }
    if (input.notes !== undefined) {
      params.push(input.notes);
      setParts.push(`notes = $${params.length}`);
    }

    if (setParts.length === 0) {
      return queryCompanyById(db, userId, companyId);
    }

    setParts.push('updated_at = NOW()');

    try {
      const updateRes = await db.query<{ id: string }>(
        `UPDATE companies
         SET ${setParts.join(', ')}
         WHERE user_id = $1 AND id = $2
         RETURNING id`,
        params
      );
      if (updateRes.rows.length === 0) {
        return null;
      }
      return queryCompanyById(db, userId, companyId);
    } catch (error) {
      throwMappedPgError(error, 'A company with this name already exists.');
    }
  }

  async setArchived(
    userId: string,
    companyId: string,
    archived: boolean
  ): Promise<CompanyDto | null> {
    if (!isUuid(userId) || !isUuid(companyId)) {
      return null;
    }
    const db = requirePool(this.pool);
    return withTransaction(db, async (client) => {
      const updated = await client.query<{ id: string }>(
        `UPDATE companies
         SET
           archived_at = CASE
             WHEN $3::boolean THEN COALESCE(archived_at, NOW())
             ELSE NULL
           END,
           updated_at = NOW()
         WHERE id = $1 AND user_id = $2
         RETURNING id`,
        [companyId, userId, archived]
      );
      if ((updated.rowCount ?? 0) === 0) {
        return null;
      }
      return queryCompanyById(client, userId, companyId);
    });
  }
}
