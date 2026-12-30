import type {
  CreateHrContactInput,
  HrCompanyLinkDto,
  HrContactDto,
  HrLinkedApplicationDto,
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
import {
  HR_EMAILS_SUBQUERY_SQL,
  HR_PHONES_SUBQUERY_SQL,
  mapHrMethodList,
  replaceHrContactMethods,
  resolveHrMethodUpdate
} from './hrContactMethods.js';

interface HrContactRow {
  id: string;
  company_id: string | null;
  company_name: string | null;
  full_name: string;
  email: string | null;
  emails: string[];
  phone: string | null;
  phones: string[];
  linkedin_url: string | null;
  role_title: string | null;
  notes: string | null;
  application_count: number;
  cautious_application_count: number;
  linked_companies: HrCompanyLinkDto[];
  linked_applications?: Array<
    Omit<HrLinkedApplicationDto, 'cautionedAt' | 'archivedAt'> & {
      cautionedAt: Date | string | null;
      archivedAt: Date | string | null;
    }
  >;
  archived_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

const HR_SELECT_COLUMNS = `
  h.id,
  h.company_id,
  c.name AS company_name,
  h.full_name,
  h.email,
  ${HR_EMAILS_SUBQUERY_SQL} AS emails,
  h.phone,
  ${HR_PHONES_SUBQUERY_SQL} AS phones,
  h.linkedin_url,
  h.role_title,
  h.notes,
  COALESCE(hr_app_counts.application_count, 0) AS application_count,
  COALESCE(hr_app_counts.cautious_application_count, 0) AS cautious_application_count,
  COALESCE(
    (
      SELECT json_agg(
        json_build_object(
          'id', lc.id,
          'name', lc.name,
          'applicationCount', lc.application_count,
          'cautiousApplicationCount', lc.cautious_application_count
        )
        ORDER BY lc.name ASC
      )
      FROM (
        SELECT
          jc.id,
          jc.name,
          COUNT(*)::int AS application_count,
          COUNT(*) FILTER (WHERE j.cautioned_at IS NOT NULL)::int AS cautious_application_count
        FROM job_application_hrs jah
        INNER JOIN job_applications j ON j.id = jah.job_application_id AND j.user_id = h.user_id AND j.is_draft = FALSE
        INNER JOIN companies jc ON jc.id = j.company_id
        WHERE jah.hr_contact_id = h.id
        GROUP BY jc.id, jc.name
      ) lc
    ),
    '[]'::json
  ) AS linked_companies,
  h.archived_at,
  h.created_at,
  h.updated_at
`;

const HR_COUNT_LATERAL_SQL = `
  LEFT JOIN LATERAL (
    SELECT
      COUNT(*)::int AS application_count,
      COUNT(*) FILTER (WHERE j.cautioned_at IS NOT NULL)::int AS cautious_application_count
    FROM job_application_hrs jah
    INNER JOIN job_applications j ON j.id = jah.job_application_id AND j.user_id = h.user_id AND j.is_draft = FALSE
    WHERE jah.hr_contact_id = h.id
  ) hr_app_counts ON TRUE
`;

const HR_SELECT_SQL = `
  SELECT ${HR_SELECT_COLUMNS}
  FROM hr_contacts h
  LEFT JOIN companies c ON c.id = h.company_id AND c.user_id = h.user_id
  ${HR_COUNT_LATERAL_SQL}
`;

const HR_DETAIL_SELECT_SQL = `
  SELECT
    ${HR_SELECT_COLUMNS},
    COALESCE(
      (
        SELECT json_agg(
          json_build_object(
            'id', j.id,
            'jobTitle', j.job_title,
            'companyId', j.company_id,
            'companyName', jc.name,
            'status', j.status,
            'appliedAt', TO_CHAR(j.applied_at, 'YYYY-MM-DD'),
            'cautionedAt', j.cautioned_at,
            'cautionReason', j.caution_reason,
            'archivedAt', j.archived_at
          )
          ORDER BY (j.cautioned_at IS NOT NULL) DESC, j.applied_at DESC, j.created_at DESC, j.id DESC
        )
        FROM job_application_hrs jah
        INNER JOIN job_applications j ON j.id = jah.job_application_id AND j.user_id = h.user_id AND j.is_draft = FALSE
        INNER JOIN companies jc ON jc.id = j.company_id
        WHERE jah.hr_contact_id = h.id
      ),
      '[]'::json
    ) AS linked_applications
  FROM hr_contacts h
  LEFT JOIN companies c ON c.id = h.company_id AND c.user_id = h.user_id
  ${HR_COUNT_LATERAL_SQL}
`;

function mapHrRow(row: HrContactRow): HrContactDto {
  const linkedCompanies: HrCompanyLinkDto[] = Array.isArray(row.linked_companies)
    ? row.linked_companies.map((company) => ({
        id: company.id,
        name: company.name,
        applicationCount: Number(company.applicationCount ?? 0),
        cautiousApplicationCount: Number(company.cautiousApplicationCount ?? 0)
      }))
    : [];

  const emails = mapHrMethodList(row.emails, row.email);
  const phones = mapHrMethodList(row.phones, row.phone);

  const dto: HrContactDto = {
    id: row.id,
    companyId: row.company_id,
    companyName: row.company_name,
    fullName: row.full_name,
    email: emails[0] ?? row.email,
    emails,
    phone: phones[0] ?? row.phone,
    phones,
    linkedinUrl: row.linkedin_url,
    roleTitle: row.role_title,
    notes: row.notes,
    applicationCount: Number(row.application_count ?? 0),
    cautiousApplicationCount: Number(row.cautious_application_count ?? 0),
    linkedCompanies,
    archivedAt: row.archived_at ? toIsoString(row.archived_at) : null,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at)
  };

  if (Array.isArray(row.linked_applications)) {
    dto.linkedApplications = row.linked_applications.map((app) => ({
      id: app.id,
      jobTitle: app.jobTitle,
      companyId: app.companyId,
      companyName: app.companyName,
      status: app.status,
      appliedAt: app.appliedAt,
      cautionedAt: app.cautionedAt ? toIsoString(app.cautionedAt) : null,
      cautionReason: app.cautionReason ?? null,
      archivedAt: app.archivedAt ? toIsoString(app.archivedAt) : null
    }));
  }

  return dto;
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
    `${HR_DETAIL_SELECT_SQL}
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
    const idx = params.length;
    whereParts.push(
      `(
        h.company_id = $${idx}
        OR EXISTS (
          SELECT 1
          FROM job_application_hrs jah_c
          INNER JOIN job_applications j_c ON j_c.id = jah_c.job_application_id
          WHERE jah_c.hr_contact_id = h.id
            AND j_c.user_id = h.user_id
            AND j_c.company_id = $${idx}
            AND j_c.is_draft = FALSE
        )
      )`
    );
  }

  if (filters?.query && filters.query.trim().length > 0) {
    params.push(`%${filters.query.trim()}%`);
    const idx = params.length;
    whereParts.push(
      `(
        h.full_name ILIKE $${idx}
        OR COALESCE(h.email, '') ILIKE $${idx}
        OR COALESCE(h.phone, '') ILIKE $${idx}
        OR COALESCE(h.role_title, '') ILIKE $${idx}
        OR COALESCE(c.name, '') ILIKE $${idx}
        OR EXISTS (
          SELECT 1
          FROM hr_contact_methods hm_q
          WHERE hm_q.hr_contact_id = h.id
            AND hm_q.value ILIKE $${idx}
        )
        OR EXISTS (
          SELECT 1
          FROM job_application_hrs jah_q
          INNER JOIN job_applications j_q ON j_q.id = jah_q.job_application_id
          INNER JOIN companies c_q ON c_q.id = j_q.company_id
          WHERE jah_q.hr_contact_id = h.id
            AND j_q.user_id = h.user_id
            AND j_q.is_draft = FALSE
            AND c_q.name ILIKE $${idx}
        )
      )`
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
      return await withTransaction(db, async (client) => {
        await verifyCompanyOwnership(client, userId, input.companyId);
        const emails = mapHrMethodList(input.emails, input.email);
        const phones = mapHrMethodList(input.phones, input.phone);
        const inserted = await client.query<{ id: string }>(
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
            emails[0] ?? null,
            phones[0] ?? null,
            input.linkedinUrl ?? null,
            input.roleTitle ?? null,
            input.notes ?? null
          ]
        );
        const insertedId = inserted.rows[0]?.id;
        if (!insertedId) {
          throw new Error('Failed to create HR contact.');
        }
        await replaceHrContactMethods(client, userId, insertedId, 'email', emails);
        await replaceHrContactMethods(client, userId, insertedId, 'phone', phones);
        const created = await queryHrById(client, userId, insertedId);
        if (!created) {
          throw new Error('Created HR contact could not be loaded.');
        }
        return created;
      });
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
      return await withTransaction(db, async (client) => {
        const existingRes = await client.query<{ id: string }>(
          `SELECT id FROM hr_contacts WHERE user_id = $1 AND id = $2 FOR UPDATE`,
          [userId, hrId]
        );
        if (existingRes.rows.length === 0) {
          return null;
        }

        await verifyCompanyOwnership(client, userId, input.companyId);

        const emailUpdate = await resolveHrMethodUpdate(
          client,
          userId,
          hrId,
          'email',
          input.emails,
          input.email
        );
        const phoneUpdate = await resolveHrMethodUpdate(
          client,
          userId,
          hrId,
          'phone',
          input.phones,
          input.phone
        );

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
        if (emailUpdate.shouldSync) {
          params.push(emailUpdate.values[0] ?? null);
          setParts.push(`email = $${params.length}`);
        }
        if (phoneUpdate.shouldSync) {
          params.push(phoneUpdate.values[0] ?? null);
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

        if (setParts.length > 0) {
          setParts.push('updated_at = NOW()');
          await client.query(
            `UPDATE hr_contacts
             SET ${setParts.join(', ')}
             WHERE user_id = $1 AND id = $2`,
            params
          );
        }

        if (emailUpdate.shouldSync) {
          await replaceHrContactMethods(client, userId, hrId, 'email', emailUpdate.values);
        }
        if (phoneUpdate.shouldSync) {
          await replaceHrContactMethods(client, userId, hrId, 'phone', phoneUpdate.values);
        }

        return queryHrById(client, userId, hrId);
      });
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
