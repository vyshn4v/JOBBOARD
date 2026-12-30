import {
  APPLICATION_STATUSES,
  WEBSITE_LABELS,
  WORK_MODES,
  type ApplicationStatus,
  type CautiousApplicationMatchDto,
  type HrCompanyLinkDto,
  type HrContactDto,
  type JobApplicationSource,
  type MuseLookupCompanyMatchDto,
  type MuseLookupDraftMatchDto,
  type MuseLookupHrMatchDto,
  type MuseLookupJobMatchDto,
  type MuseLookupResultDto,
  type MuseLookupResumeDto
} from '@jobboard/shared';
import type { Pool } from 'pg';
import type {
  MuseLookupFilters,
  MuseLookupRepository
} from '../../../domain/repositories/MuseLookupRepository.js';
import { isUuid, requirePool } from '../pool.js';
import { mapHrMethodList } from './hrContactMethods.js';
import { mapWebsiteRow, toIsoString, type WebsiteRowLike } from './pgRowMappers.js';

interface MuseLookupSqlRow {
  companies: Array<{
    id: string;
    name: string;
    industry: string | null;
    location: string | null;
    notes: string | null;
    websites: WebsiteRowLike[];
    hrCount: number;
    applicationCount: number;
    cautiousApplicationCount: number;
    exactMatch: boolean;
  }>;
  hr_contacts: Array<{
    id: string;
    companyId: string | null;
    companyName: string | null;
    fullName: string;
    email: string | null;
    emails: string[];
    phone: string | null;
    phones: string[];
    linkedinUrl: string | null;
    roleTitle: string | null;
    applicationCount: number;
    cautiousApplicationCount: number;
    linkedCompanies: HrCompanyLinkDto[];
    exactMatch: boolean;
  }>;
  resumes: Array<{
    id: string;
    title: string;
    version: number;
    fileName: string;
    driveUrl: string;
    createdAt: Date | string;
  }>;
  existing_jobs: Array<{
    id: string;
    jobTitle: string;
    jobUrl: string | null;
    externalRef: string | null;
    companyId: string;
    companyName: string;
    status: ApplicationStatus;
    appliedAt: string;
    archivedAt: Date | string | null;
    matchedBy: string[];
  }>;
  existing_drafts: Array<{
    id: string;
    jobTitle: string;
    jobUrl: string | null;
    externalRef: string | null;
    companyId: string;
    companyName: string;
    status: ApplicationStatus;
    hasResume: boolean;
    source: JobApplicationSource;
    updatedAt: Date | string;
    matchedBy: string[];
  }>;
  cautious_matches: Array<{
    id: string;
    jobTitle: string;
    companyId: string;
    companyName: string;
    status: ApplicationStatus;
    appliedAt: string;
    cautionedAt: Date | string;
    cautionReason: string | null;
    archivedAt: Date | string | null;
    matchedCompany: boolean;
    matchedHrIds: string[];
    hrContacts: Pick<HrContactDto, 'id' | 'fullName' | 'roleTitle' | 'email'>[];
  }>;
}

const MUSE_LOOKUP_SQL = `
  WITH matched_companies AS (
    SELECT
      c.id,
      c.name,
      c.industry,
      c.location,
      c.notes,
      c.updated_at,
      (
        ($3::text IS NOT NULL AND LOWER(BTRIM(c.name)) = LOWER(BTRIM($3::text)))
        OR (
          $4::text IS NOT NULL
          AND EXISTS (
            SELECT 1
            FROM company_websites w_e
            WHERE w_e.company_id = c.id
              AND w_e.user_id = $1
              AND STRPOS(LOWER(w_e.url), LOWER($4::text)) > 0
          )
        )
      ) AS exact_match
    FROM companies c
    WHERE c.user_id = $1
      AND c.archived_at IS NULL
      AND (
        ($2::text IS NULL AND $3::text IS NULL AND $4::text IS NULL)
        OR ($3::text IS NOT NULL AND c.name ILIKE '%' || $3::text || '%')
        OR (
          $4::text IS NOT NULL
          AND EXISTS (
            SELECT 1
            FROM company_websites w_m
            WHERE w_m.company_id = c.id
              AND w_m.user_id = $1
              AND STRPOS(LOWER(w_m.url), LOWER($4::text)) > 0
          )
        )
        OR (
          $2::text IS NOT NULL
          AND (
            c.name ILIKE '%' || $2::text || '%'
            OR EXISTS (
              SELECT 1
              FROM company_websites w_q
              WHERE w_q.company_id = c.id
                AND w_q.user_id = $1
                AND w_q.url ILIKE '%' || $2::text || '%'
            )
          )
        )
      )
    ORDER BY exact_match DESC, c.updated_at DESC, c.name ASC
    LIMIT $11
  ),
  matched_hrs AS (
    SELECT
      h.id,
      h.company_id,
      hc.name AS company_name,
      h.full_name,
      h.email,
      h.phone,
      h.linkedin_url,
      h.role_title,
      h.updated_at,
      (
        ($5::text IS NOT NULL AND LOWER(BTRIM(h.full_name)) = LOWER(BTRIM($5::text)))
        OR (
          $6::text IS NOT NULL
          AND (
            LOWER(COALESCE(h.email, '')) = LOWER($6::text)
            OR EXISTS (
              SELECT 1
              FROM hr_contact_methods hm_e
              WHERE hm_e.hr_contact_id = h.id
                AND hm_e.user_id = $1
                AND hm_e.kind = 'email'
                AND LOWER(hm_e.value) = LOWER($6::text)
            )
          )
        )
        OR (
          $7::text IS NOT NULL
          AND (
            LOWER(COALESCE(h.phone, '')) = LOWER($7::text)
            OR EXISTS (
              SELECT 1
              FROM hr_contact_methods hm_p
              WHERE hm_p.hr_contact_id = h.id
                AND hm_p.user_id = $1
                AND hm_p.kind = 'phone'
                AND LOWER(hm_p.value) = LOWER($7::text)
            )
          )
        )
      ) AS exact_match
    FROM hr_contacts h
    LEFT JOIN companies hc ON hc.id = h.company_id AND hc.user_id = $1
    WHERE h.user_id = $1
      AND h.archived_at IS NULL
      AND (
        ($2::text IS NULL AND $3::text IS NULL AND $4::text IS NULL AND $5::text IS NULL AND $6::text IS NULL AND $7::text IS NULL)
        OR ($5::text IS NOT NULL AND h.full_name ILIKE '%' || $5::text || '%')
        OR (
          $6::text IS NOT NULL
          AND (
            COALESCE(h.email, '') ILIKE '%' || $6::text || '%'
            OR EXISTS (
              SELECT 1
              FROM hr_contact_methods hm_em
              WHERE hm_em.hr_contact_id = h.id
                AND hm_em.user_id = $1
                AND hm_em.kind = 'email'
                AND hm_em.value ILIKE '%' || $6::text || '%'
            )
          )
        )
        OR (
          $7::text IS NOT NULL
          AND (
            COALESCE(h.phone, '') ILIKE '%' || $7::text || '%'
            OR EXISTS (
              SELECT 1
              FROM hr_contact_methods hm_ph
              WHERE hm_ph.hr_contact_id = h.id
                AND hm_ph.user_id = $1
                AND hm_ph.kind = 'phone'
                AND hm_ph.value ILIKE '%' || $7::text || '%'
            )
          )
        )
        OR (
          $2::text IS NOT NULL
          AND (
            h.full_name ILIKE '%' || $2::text || '%'
            OR COALESCE(h.email, '') ILIKE '%' || $2::text || '%'
            OR COALESCE(h.phone, '') ILIKE '%' || $2::text || '%'
            OR COALESCE(hc.name, '') ILIKE '%' || $2::text || '%'
            OR EXISTS (
              SELECT 1
              FROM hr_contact_methods hm_q
              WHERE hm_q.hr_contact_id = h.id
                AND hm_q.user_id = $1
                AND hm_q.value ILIKE '%' || $2::text || '%'
            )
          )
        )
        OR (
          ($3::text IS NOT NULL OR $4::text IS NOT NULL)
          AND (
            h.company_id IN (SELECT mc.id FROM matched_companies mc)
            OR EXISTS (
              SELECT 1
              FROM job_application_hrs jah_mc
              INNER JOIN job_applications j_mc ON j_mc.id = jah_mc.job_application_id
              WHERE jah_mc.hr_contact_id = h.id
                AND j_mc.user_id = $1
                AND j_mc.company_id IN (SELECT mc.id FROM matched_companies mc)
            )
          )
        )
      )
    ORDER BY exact_match DESC, h.updated_at DESC, h.full_name ASC
    LIMIT $11
  )
  SELECT
    COALESCE(
      (
        SELECT json_agg(
          json_build_object(
            'id', c.id,
            'name', c.name,
            'industry', c.industry,
            'location', c.location,
            'notes', c.notes,
            'exactMatch', c.exact_match,
            'websites', COALESCE(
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
                WHERE w.company_id = c.id AND w.user_id = $1
              ),
              '[]'::json
            ),
            'hrCount', (
              SELECT COUNT(DISTINCT h2.id)::int
              FROM hr_contacts h2
              WHERE h2.user_id = $1
                AND h2.archived_at IS NULL
                AND (
                  h2.company_id = c.id
                  OR EXISTS (
                    SELECT 1
                    FROM job_application_hrs jah2
                    INNER JOIN job_applications j2 ON j2.id = jah2.job_application_id
                    WHERE jah2.hr_contact_id = h2.id
                      AND j2.user_id = $1
                      AND j2.company_id = c.id
                      AND j2.is_draft = FALSE
                  )
                )
            ),
            'applicationCount', (
              SELECT COUNT(*)::int
              FROM job_applications j3
              WHERE j3.company_id = c.id AND j3.user_id = $1 AND j3.is_draft = FALSE
            ),
            'cautiousApplicationCount', (
              SELECT COUNT(*)::int
              FROM job_applications j4
              WHERE j4.company_id = c.id AND j4.user_id = $1 AND j4.is_draft = FALSE AND j4.cautioned_at IS NOT NULL
            )
          )
          ORDER BY c.exact_match DESC, c.updated_at DESC, c.name ASC
        )
        FROM matched_companies c
      ),
      '[]'::json
    ) AS companies,
    COALESCE(
      (
        SELECT json_agg(
          json_build_object(
            'id', h.id,
            'companyId', h.company_id,
            'companyName', h.company_name,
            'fullName', h.full_name,
            'email', h.email,
            'emails', COALESCE(
              (
                SELECT json_agg(m.value ORDER BY m.is_primary DESC, m.sort_order ASC, m.created_at ASC)
                FROM hr_contact_methods m
                WHERE m.hr_contact_id = h.id AND m.user_id = $1 AND m.kind = 'email'
              ),
              '[]'::json
            ),
            'phone', h.phone,
            'phones', COALESCE(
              (
                SELECT json_agg(m.value ORDER BY m.is_primary DESC, m.sort_order ASC, m.created_at ASC)
                FROM hr_contact_methods m
                WHERE m.hr_contact_id = h.id AND m.user_id = $1 AND m.kind = 'phone'
              ),
              '[]'::json
            ),
            'linkedinUrl', h.linkedin_url,
            'roleTitle', h.role_title,
            'exactMatch', h.exact_match,
            'applicationCount', (
              SELECT COUNT(*)::int
              FROM job_application_hrs jah
              INNER JOIN job_applications j ON j.id = jah.job_application_id AND j.user_id = $1 AND j.is_draft = FALSE
              WHERE jah.hr_contact_id = h.id
            ),
            'cautiousApplicationCount', (
              SELECT COUNT(*)::int
              FROM job_application_hrs jah
              INNER JOIN job_applications j ON j.id = jah.job_application_id AND j.user_id = $1 AND j.is_draft = FALSE
              WHERE jah.hr_contact_id = h.id AND j.cautioned_at IS NOT NULL
            ),
            'linkedCompanies', COALESCE(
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
                  INNER JOIN job_applications j ON j.id = jah.job_application_id AND j.user_id = $1 AND j.is_draft = FALSE
                  INNER JOIN companies jc ON jc.id = j.company_id
                  WHERE jah.hr_contact_id = h.id
                  GROUP BY jc.id, jc.name
                ) lc
              ),
              '[]'::json
            )
          )
          ORDER BY h.exact_match DESC, h.updated_at DESC, h.full_name ASC
        )
        FROM matched_hrs h
      ),
      '[]'::json
    ) AS hr_contacts,
    COALESCE(
      (
        SELECT json_agg(
          json_build_object(
            'id', r.id,
            'title', r.title,
            'version', r.version,
            'fileName', r.file_name,
            'driveUrl', r.drive_url,
            'createdAt', r.created_at
          )
          ORDER BY r.created_at DESC, r.version DESC, r.id DESC
        )
        FROM (
          SELECT id, title, version, file_name, drive_url, created_at
          FROM resumes
          WHERE user_id = $1 AND archived_at IS NULL
          ORDER BY created_at DESC, version DESC, id DESC
          LIMIT 50
        ) r
      ),
      '[]'::json
    ) AS resumes,
    COALESCE(
      (
        SELECT json_agg(
          json_build_object(
            'id', ej.id,
            'jobTitle', ej.job_title,
            'jobUrl', ej.job_url,
            'externalRef', ej.external_ref,
            'companyId', ej.company_id,
            'companyName', ej.company_name,
            'status', ej.status,
            'appliedAt', ej.applied_at,
            'archivedAt', ej.archived_at,
            'matchedBy', ej.matched_by
          )
          ORDER BY ej.applied_at DESC, ej.created_at DESC, ej.id DESC
        )
        FROM (
          SELECT
            j.id,
            j.job_title,
            j.job_url,
            j.external_ref,
            j.company_id,
            c.name AS company_name,
            j.status,
            TO_CHAR(j.applied_at, 'YYYY-MM-DD') AS applied_at,
            j.archived_at,
            j.created_at,
            ARRAY_REMOVE(
              ARRAY[
                CASE WHEN $10::text IS NOT NULL AND LOWER(COALESCE(j.external_ref, '')) = LOWER($10::text) THEN 'externalRef' END,
                CASE WHEN $9::text IS NOT NULL AND LOWER(COALESCE(j.job_url, '')) = LOWER($9::text) THEN 'jobUrl' END,
                CASE WHEN $3::text IS NOT NULL AND $8::text IS NOT NULL AND c.name ILIKE '%' || $3::text || '%' AND j.job_title ILIKE '%' || $8::text || '%' THEN 'companyAndTitle' END,
                CASE WHEN $8::text IS NOT NULL AND $3::text IS NULL AND j.job_title ILIKE '%' || $8::text || '%' THEN 'jobTitle' END,
                CASE WHEN $3::text IS NOT NULL AND $8::text IS NULL AND c.name ILIKE '%' || $3::text || '%' THEN 'companyName' END,
                CASE WHEN $2::text IS NOT NULL AND (j.job_title ILIKE '%' || $2::text || '%' OR c.name ILIKE '%' || $2::text || '%' OR COALESCE(j.job_url, '') ILIKE '%' || $2::text || '%' OR COALESCE(j.external_ref, '') ILIKE '%' || $2::text || '%') THEN 'query' END
              ],
              NULL
            ) AS matched_by
          FROM job_applications j
          INNER JOIN companies c ON c.id = j.company_id
          WHERE j.user_id = $1
            AND j.is_draft = FALSE
            AND (
              ($2::text IS NOT NULL AND (j.job_title ILIKE '%' || $2::text || '%' OR c.name ILIKE '%' || $2::text || '%' OR COALESCE(j.job_url, '') ILIKE '%' || $2::text || '%' OR COALESCE(j.external_ref, '') ILIKE '%' || $2::text || '%'))
              OR ($10::text IS NOT NULL AND LOWER(COALESCE(j.external_ref, '')) = LOWER($10::text))
              OR ($9::text IS NOT NULL AND LOWER(COALESCE(j.job_url, '')) = LOWER($9::text))
              OR ($3::text IS NOT NULL AND $8::text IS NOT NULL AND c.name ILIKE '%' || $3::text || '%' AND j.job_title ILIKE '%' || $8::text || '%')
              OR ($8::text IS NOT NULL AND $3::text IS NULL AND j.job_title ILIKE '%' || $8::text || '%')
              OR ($3::text IS NOT NULL AND $8::text IS NULL AND c.name ILIKE '%' || $3::text || '%')
            )
          ORDER BY j.applied_at DESC, j.created_at DESC, j.id DESC
          LIMIT $11
        ) ej
      ),
      '[]'::json
    ) AS existing_jobs,
    COALESCE(
      (
        SELECT json_agg(
          json_build_object(
            'id', ed.id,
            'jobTitle', ed.job_title,
            'jobUrl', ed.job_url,
            'externalRef', ed.external_ref,
            'companyId', ed.company_id,
            'companyName', ed.company_name,
            'status', ed.status,
            'hasResume', ed.has_resume,
            'source', ed.source,
            'updatedAt', ed.updated_at,
            'matchedBy', ed.matched_by
          )
          ORDER BY ed.updated_at DESC, ed.created_at DESC, ed.id DESC
        )
        FROM (
          SELECT
            j.id,
            j.job_title,
            j.job_url,
            j.external_ref,
            j.company_id,
            c.name AS company_name,
            j.status,
            (j.resume_id IS NOT NULL) AS has_resume,
            j.source,
            j.updated_at,
            j.created_at,
            ARRAY_REMOVE(
              ARRAY[
                CASE WHEN $10::text IS NOT NULL AND LOWER(COALESCE(j.external_ref, '')) = LOWER($10::text) THEN 'externalRef' END,
                CASE WHEN $9::text IS NOT NULL AND LOWER(COALESCE(j.job_url, '')) = LOWER($9::text) THEN 'jobUrl' END,
                CASE WHEN $3::text IS NOT NULL AND $8::text IS NOT NULL AND c.name ILIKE '%' || $3::text || '%' AND j.job_title ILIKE '%' || $8::text || '%' THEN 'companyAndTitle' END,
                CASE WHEN $8::text IS NOT NULL AND $3::text IS NULL AND j.job_title ILIKE '%' || $8::text || '%' THEN 'jobTitle' END,
                CASE WHEN $3::text IS NOT NULL AND $8::text IS NULL AND c.name ILIKE '%' || $3::text || '%' THEN 'companyName' END,
                CASE WHEN $2::text IS NOT NULL AND (j.job_title ILIKE '%' || $2::text || '%' OR c.name ILIKE '%' || $2::text || '%' OR COALESCE(j.job_url, '') ILIKE '%' || $2::text || '%' OR COALESCE(j.external_ref, '') ILIKE '%' || $2::text || '%') THEN 'query' END
              ],
              NULL
            ) AS matched_by
          FROM job_applications j
          INNER JOIN companies c ON c.id = j.company_id
          WHERE j.user_id = $1
            AND j.is_draft = TRUE
            AND j.archived_at IS NULL
            AND (
              ($2::text IS NULL AND $3::text IS NULL AND $8::text IS NULL AND $9::text IS NULL AND $10::text IS NULL)
              OR ($2::text IS NOT NULL AND (j.job_title ILIKE '%' || $2::text || '%' OR c.name ILIKE '%' || $2::text || '%' OR COALESCE(j.job_url, '') ILIKE '%' || $2::text || '%' OR COALESCE(j.external_ref, '') ILIKE '%' || $2::text || '%'))
              OR ($10::text IS NOT NULL AND LOWER(COALESCE(j.external_ref, '')) = LOWER($10::text))
              OR ($9::text IS NOT NULL AND LOWER(COALESCE(j.job_url, '')) = LOWER($9::text))
              OR ($3::text IS NOT NULL AND $8::text IS NOT NULL AND c.name ILIKE '%' || $3::text || '%' AND j.job_title ILIKE '%' || $8::text || '%')
              OR ($8::text IS NOT NULL AND $3::text IS NULL AND j.job_title ILIKE '%' || $8::text || '%')
              OR ($3::text IS NOT NULL AND $8::text IS NULL AND c.name ILIKE '%' || $3::text || '%')
            )
          ORDER BY j.updated_at DESC, j.created_at DESC, j.id DESC
          LIMIT $11
        ) ed
      ),
      '[]'::json
    ) AS existing_drafts,
    COALESCE(
      (
        SELECT json_agg(
          json_build_object(
            'id', cm.id,
            'jobTitle', cm.job_title,
            'companyId', cm.company_id,
            'companyName', cm.company_name,
            'status', cm.status,
            'appliedAt', cm.applied_at,
            'cautionedAt', cm.cautioned_at,
            'cautionReason', cm.caution_reason,
            'archivedAt', cm.archived_at,
            'matchedCompany', cm.matched_company,
            'matchedHrIds', cm.matched_hr_ids,
            'hrContacts', cm.hr_contacts
          )
          ORDER BY cm.cautioned_at DESC, cm.applied_at DESC, cm.id DESC
        )
        FROM (
          SELECT
            j.id,
            j.job_title,
            j.company_id,
            c.name AS company_name,
            j.status,
            TO_CHAR(j.applied_at, 'YYYY-MM-DD') AS applied_at,
            j.cautioned_at,
            j.caution_reason,
            j.archived_at,
            (j.company_id IN (SELECT mc.id FROM matched_companies mc) AND ($3::text IS NOT NULL OR $4::text IS NOT NULL)) AS matched_company,
            COALESCE(
              (
                SELECT ARRAY_AGG(jah_m.hr_contact_id ORDER BY jah_m.is_primary DESC, jah_m.hr_contact_id ASC)
                FROM job_application_hrs jah_m
                WHERE jah_m.job_application_id = j.id
                  AND ($5::text IS NOT NULL OR $6::text IS NOT NULL OR $7::text IS NOT NULL)
                  AND jah_m.hr_contact_id IN (SELECT mh.id FROM matched_hrs mh)
              ),
              ARRAY[]::uuid[]
            ) AS matched_hr_ids,
            COALESCE(
              (
                SELECT json_agg(
                  json_build_object(
                    'id', h_c.id,
                    'fullName', h_c.full_name,
                    'roleTitle', h_c.role_title,
                    'email', h_c.email
                  )
                  ORDER BY jah_c.is_primary DESC, h_c.full_name ASC
                )
                FROM job_application_hrs jah_c
                INNER JOIN hr_contacts h_c ON h_c.id = jah_c.hr_contact_id AND h_c.user_id = $1
                WHERE jah_c.job_application_id = j.id
              ),
              '[]'::json
            ) AS hr_contacts
          FROM job_applications j
          INNER JOIN companies c ON c.id = j.company_id
          WHERE j.user_id = $1
            AND j.is_draft = FALSE
            AND j.cautioned_at IS NOT NULL
            AND (
              (($3::text IS NOT NULL OR $4::text IS NOT NULL) AND j.company_id IN (SELECT mc.id FROM matched_companies mc))
              OR (
                ($5::text IS NOT NULL OR $6::text IS NOT NULL OR $7::text IS NOT NULL)
                AND EXISTS (
                  SELECT 1
                  FROM job_application_hrs jah_f
                  WHERE jah_f.job_application_id = j.id
                    AND jah_f.hr_contact_id IN (SELECT mh.id FROM matched_hrs mh)
                )
              )
            )
          ORDER BY j.cautioned_at DESC, j.applied_at DESC, j.id DESC
          LIMIT $11
        ) cm
      ),
      '[]'::json
    ) AS cautious_matches
`;

function emptyResult(): MuseLookupResultDto {
  return {
    companies: [],
    hrContacts: [],
    resumes: [],
    existingJobs: [],
    existingDrafts: [],
    cautiousMatches: [],
    schemaHints: {
      statuses: APPLICATION_STATUSES,
      workModes: WORK_MODES,
      websiteLabels: WEBSITE_LABELS,
      defaultDraftStatus: 'SAVED',
      companyRule: 'Provide either companyId or newCompany, never both.'
    }
  };
}

export class PgMuseLookupRepository implements MuseLookupRepository {
  constructor(private readonly pool: Pool | null) {}

  async lookup(userId: string, filters: MuseLookupFilters): Promise<MuseLookupResultDto> {
    if (!isUuid(userId)) {
      return emptyResult();
    }

    const db = requirePool(this.pool);
    const result = await db.query<MuseLookupSqlRow>(MUSE_LOOKUP_SQL, [
      userId,
      filters.query ?? null,
      filters.companyName ?? null,
      filters.websiteHost ?? null,
      filters.hrName ?? null,
      filters.hrEmail ?? null,
      filters.hrPhone ?? null,
      filters.jobTitle ?? null,
      filters.jobUrl ?? null,
      filters.externalRef ?? null,
      filters.limit
    ]);
    const row = result.rows[0];
    if (!row) {
      return emptyResult();
    }

    const companies: MuseLookupCompanyMatchDto[] = Array.isArray(row.companies)
      ? row.companies.map((c) => ({
          id: c.id,
          name: c.name,
          industry: c.industry,
          location: c.location,
          notes: c.notes,
          websites: Array.isArray(c.websites) ? c.websites.map(mapWebsiteRow) : [],
          hrCount: Number(c.hrCount ?? 0),
          applicationCount: Number(c.applicationCount ?? 0),
          cautiousApplicationCount: Number(c.cautiousApplicationCount ?? 0),
          exactMatch: Boolean(c.exactMatch)
        }))
      : [];

    const hrContacts: MuseLookupHrMatchDto[] = Array.isArray(row.hr_contacts)
      ? row.hr_contacts.map((hr) => {
          const emails = mapHrMethodList(hr.emails, hr.email);
          const phones = mapHrMethodList(hr.phones, hr.phone);
          return {
            id: hr.id,
            companyId: hr.companyId,
            companyName: hr.companyName,
            fullName: hr.fullName,
            email: emails[0] ?? hr.email,
            emails,
            phone: phones[0] ?? hr.phone,
            phones,
            linkedinUrl: hr.linkedinUrl,
            roleTitle: hr.roleTitle,
            applicationCount: Number(hr.applicationCount ?? 0),
            cautiousApplicationCount: Number(hr.cautiousApplicationCount ?? 0),
            linkedCompanies: Array.isArray(hr.linkedCompanies)
              ? hr.linkedCompanies.map((lc) => ({
                  id: lc.id,
                  name: lc.name,
                  applicationCount: Number(lc.applicationCount ?? 0),
                  cautiousApplicationCount: Number(lc.cautiousApplicationCount ?? 0)
                }))
              : [],
            exactMatch: Boolean(hr.exactMatch)
          };
        })
      : [];

    const resumes: MuseLookupResumeDto[] = Array.isArray(row.resumes)
      ? row.resumes.map((r) => ({
          id: r.id,
          title: r.title,
          version: Number(r.version ?? 1),
          fileName: r.fileName,
          driveUrl: r.driveUrl,
          createdAt: toIsoString(r.createdAt)
        }))
      : [];

    const existingJobs: MuseLookupJobMatchDto[] = Array.isArray(row.existing_jobs)
      ? row.existing_jobs.map((j) => ({
          id: j.id,
          jobTitle: j.jobTitle,
          jobUrl: j.jobUrl,
          externalRef: j.externalRef,
          companyId: j.companyId,
          companyName: j.companyName,
          status: j.status,
          appliedAt: j.appliedAt,
          archivedAt: j.archivedAt ? toIsoString(j.archivedAt) : null,
          matchedBy: Array.isArray(j.matchedBy) ? j.matchedBy : []
        }))
      : [];

    const existingDrafts: MuseLookupDraftMatchDto[] = Array.isArray(row.existing_drafts)
      ? row.existing_drafts.map((d) => ({
          id: d.id,
          jobTitle: d.jobTitle,
          jobUrl: d.jobUrl,
          externalRef: d.externalRef,
          companyId: d.companyId,
          companyName: d.companyName,
          status: d.status,
          hasResume: Boolean(d.hasResume),
          source: d.source,
          updatedAt: toIsoString(d.updatedAt),
          matchedBy: Array.isArray(d.matchedBy) ? d.matchedBy : []
        }))
      : [];

    const cautiousMatches: CautiousApplicationMatchDto[] = Array.isArray(row.cautious_matches)
      ? row.cautious_matches.map((m) => ({
          id: m.id,
          jobTitle: m.jobTitle,
          companyId: m.companyId,
          companyName: m.companyName,
          status: m.status,
          appliedAt: m.appliedAt,
          cautionedAt: toIsoString(m.cautionedAt),
          cautionReason: m.cautionReason,
          archivedAt: m.archivedAt ? toIsoString(m.archivedAt) : null,
          matchedCompany: Boolean(m.matchedCompany),
          matchedHrIds: Array.isArray(m.matchedHrIds) ? m.matchedHrIds : [],
          hrContacts: Array.isArray(m.hrContacts) ? m.hrContacts : []
        }))
      : [];

    return {
      companies,
      hrContacts,
      resumes,
      existingJobs,
      existingDrafts,
      cautiousMatches,
      schemaHints: emptyResult().schemaHints
    };
  }
}
