import type {
  CompanyDto,
  CreateCompanyInput,
  PaginatedResponseDto,
  PaginationParams,
  UpdateCompanyInput
} from '@jobboard/shared';
import type { Pool } from 'pg';
import type {
  CompanyListFilters,
  CompanyRepository,
  CompanySortOption
} from '../../../domain/repositories/CompanyRepository.js';
import {
  isUuid,
  requirePool,
  throwMappedPgError,
  withTransaction,
  type PgQueryable
} from '../pool.js';
import {
  computePagination,
  mapWebsiteRow,
  toIsoString,
  type WebsiteRowLike
} from './pgRowMappers.js';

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
  cautious_application_count: number;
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
      SELECT COUNT(DISTINCT h.id)::int
      FROM hr_contacts h
      WHERE h.user_id = c.user_id
        AND h.archived_at IS NULL
        AND (
          h.company_id = c.id
          OR EXISTS (
            SELECT 1
            FROM job_application_hrs jah
            INNER JOIN job_applications j ON j.id = jah.job_application_id
            WHERE jah.hr_contact_id = h.id
              AND j.user_id = c.user_id
              AND j.company_id = c.id
          )
        )
    ) AS hr_count,
    COALESCE(app_counts.application_count, 0) AS application_count,
    COALESCE(app_counts.cautious_application_count, 0) AS cautious_application_count
  FROM companies c
  LEFT JOIN LATERAL (
    SELECT
      COUNT(*)::int AS application_count,
      COUNT(*) FILTER (WHERE j.cautioned_at IS NOT NULL)::int AS cautious_application_count
    FROM job_applications j
    WHERE j.company_id = c.id AND j.user_id = c.user_id
  ) app_counts ON TRUE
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
    cautiousApplicationCount: Number(row.cautious_application_count ?? 0),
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

function buildCompanyWhere(
  userId: string,
  filters?: CompanyListFilters
): { whereClause: string; params: unknown[]; isArchived: boolean } {
  const params: unknown[] = [userId];
  const isArchived = filters?.archived === true;
  const whereParts = [
    'c.user_id = $1',
    isArchived ? 'c.archived_at IS NOT NULL' : 'c.archived_at IS NULL'
  ];

  if (filters?.cautious === true) {
    whereParts.push(
      `EXISTS (
        SELECT 1
        FROM job_applications jc
        WHERE jc.company_id = c.id AND jc.user_id = c.user_id AND jc.cautioned_at IS NOT NULL
      )`
    );
  } else if (filters?.cautious === false) {
    whereParts.push(
      `NOT EXISTS (
        SELECT 1
        FROM job_applications jc
        WHERE jc.company_id = c.id AND jc.user_id = c.user_id AND jc.cautioned_at IS NOT NULL
      )`
    );
  }

  if (filters?.hasApplications === true) {
    whereParts.push(
      `EXISTS (
        SELECT 1
        FROM job_applications ja
        WHERE ja.company_id = c.id AND ja.user_id = c.user_id
      )`
    );
  } else if (filters?.hasApplications === false) {
    whereParts.push(
      `NOT EXISTS (
        SELECT 1
        FROM job_applications ja
        WHERE ja.company_id = c.id AND ja.user_id = c.user_id
      )`
    );
  }

  if (filters?.query && filters.query.trim().length > 0) {
    params.push(`%${filters.query.trim()}%`);
    const idx = params.length;
    whereParts.push(
      `(
        c.name ILIKE $${idx}
        OR COALESCE(c.industry, '') ILIKE $${idx}
        OR COALESCE(c.location, '') ILIKE $${idx}
        OR EXISTS (
          SELECT 1
          FROM company_websites w2
          WHERE w2.company_id = c.id AND w2.user_id = c.user_id AND w2.url ILIKE $${idx}
        )
      )`
    );
  }

  return { whereClause: whereParts.join(' AND '), params, isArchived };
}

function getCompanyOrderBy(isArchived: boolean, sort?: CompanySortOption): string {
  if (sort === 'recent') {
    return 'ORDER BY c.created_at DESC, c.name ASC, c.id ASC';
  }
  if (sort === 'apps') {
    return 'ORDER BY COALESCE(app_counts.application_count, 0) DESC, c.name ASC, c.id ASC';
  }
  if (sort === 'cautious') {
    return 'ORDER BY COALESCE(app_counts.cautious_application_count, 0) DESC, c.name ASC, c.id ASC';
  }
  return isArchived
    ? 'ORDER BY c.archived_at DESC, c.name ASC, c.created_at DESC, c.id ASC'
    : 'ORDER BY c.name ASC, c.created_at DESC, c.id ASC';
}

export class PgCompanyRepository implements CompanyRepository {
  constructor(private readonly pool: Pool | null) {}

  async listByUser(
    userId: string,
    filters?: CompanyListFilters
  ): Promise<CompanyDto[]> {
    if (!isUuid(userId)) {
      return [];
    }
    const db = requirePool(this.pool);
    const { whereClause, params, isArchived } = buildCompanyWhere(userId, filters);

    const result = await db.query<CompanyDtoRow>(
      `${COMPANY_SELECT_SQL}
       WHERE ${whereClause}
       ${getCompanyOrderBy(isArchived, filters?.sort)}`,
      params
    );

    return result.rows.map(mapCompanyRow);
  }

  async listPageByUser(
    userId: string,
    filters: CompanyListFilters,
    pagination: PaginationParams
  ): Promise<PaginatedResponseDto<CompanyDto>> {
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
    const { whereClause, params, isArchived } = buildCompanyWhere(userId, filters);
    const countResult = await db.query<{ total_count: number }>(
      `SELECT COUNT(*)::int AS total_count
       FROM companies c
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

    const result = await db.query<CompanyDtoRow>(
      `${COMPANY_SELECT_SQL}
       WHERE ${whereClause}
       ${getCompanyOrderBy(isArchived, filters.sort)}
       LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
      pageParams
    );

    return {
      items: result.rows.map(mapCompanyRow),
      total: meta.total,
      page: meta.page,
      limit: meta.limit,
      totalPages: meta.totalPages
    };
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
