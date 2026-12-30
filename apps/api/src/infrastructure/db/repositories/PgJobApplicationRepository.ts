import type {
  ApplicationStatus,
  CautiousApplicationMatchDto,
  CreateCompanyInput,
  CreateHrContactInput,
  CreateJobApplicationInput,
  CreateResumeInput,
  HrContactDto,
  JobApplicationDetailDto,
  JobApplicationListItemDto,
  JobApplicationNoteDto,
  JobApplicationSource,
  PaginatedResponseDto,
  PaginationParams,
  PromoteDraftJobApplicationInput,
  StatusHistoryEntryDto,
  UpdateDraftJobApplicationInput,
  UpdateJobApplicationInput
} from '@jobboard/shared';
import type { Pool, PoolClient } from 'pg';
import { extractBaseFileName } from '../../../application/useCases/resumes/resumeVersioning.js';
import { DomainError } from '../../../domain/errors/DomainError.js';
import type {
  CautionLookupParams,
  CreateJobApplicationOptions,
  JobApplicationFilters,
  JobApplicationRepository,
  StaleRejectionResult
} from '../../../domain/repositories/JobApplicationRepository.js';
import {
  isUuid,
  requirePool,
  throwMappedPgError,
  withTransaction,
  type PgQueryable
} from '../pool.js';
import {
  computePagination,
  mapResumeRow,
  mapWebsiteRow,
  toIsoString,
  type ResumeRowLike,
  type WebsiteRowLike
} from './pgRowMappers.js';
import {
  HR_EMAILS_SUBQUERY_SQL,
  HR_PHONES_SUBQUERY_SQL,
  mapHrMethodList,
  replaceHrContactMethods
} from './hrContactMethods.js';

interface JobListRow {
  id: string;
  job_title: string;
  job_url: string | null;
  status: ApplicationStatus;
  applied_at: string;
  work_mode: string | null;
  salary_range: string | null;
  location: string | null;
  notes: string | null;
  company_id: string;
  company_name: string;
  website_id: string | null;
  website_url: string | null;
  hr_contacts: Pick<HrContactDto, 'id' | 'fullName' | 'roleTitle' | 'email'>[];
  resume_id: string | null;
  resume_title: string | null;
  resume_version: number | null;
  resume_drive_url: string | null;
  cautioned_at: Date | null;
  caution_reason: string | null;
  is_draft: boolean;
  source: JobApplicationSource;
  external_ref: string | null;
  promoted_at: Date | null;
  archived_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

interface CautiousMatchRow {
  id: string;
  job_title: string;
  company_id: string;
  company_name: string;
  status: ApplicationStatus;
  applied_at: string;
  cautioned_at: Date;
  caution_reason: string | null;
  archived_at: Date | null;
  matched_company: boolean;
  matched_hr_ids: string[];
  hr_contacts: Pick<HrContactDto, 'id' | 'fullName' | 'roleTitle' | 'email'>[];
}

interface JobDetailRow {
  id: string;
  job_title: string;
  job_url: string | null;
  status: ApplicationStatus;
  applied_at: string;
  work_mode: string | null;
  salary_range: string | null;
  location: string | null;
  notes: string | null;
  website_id: string | null;
  cautioned_at: Date | null;
  caution_reason: string | null;
  is_draft: boolean;
  source: JobApplicationSource;
  external_ref: string | null;
  promoted_at: Date | null;
  archived_at: Date | null;
  created_at: Date;
  updated_at: Date;
  company_id: string;
  company_name: string;
  company_industry: string | null;
  company_location: string | null;
  company_notes: string | null;
  company_cautious_application_count: number;
  company_websites: WebsiteRowLike[];
  hr_contacts: Array<{
    id: string;
    companyId: string | null;
    companyName: string | null;
    fullName: string;
    email: string | null;
    emails?: string[];
    phone: string | null;
    phones?: string[];
    linkedinUrl: string | null;
    roleTitle: string | null;
    notes: string | null;
    applicationCount: number;
    cautiousApplicationCount: number;
    archivedAt: Date | string | null;
    createdAt: Date | string;
    updatedAt: Date | string;
  }>;
  resume: ResumeRowLike | null;
  status_history: Array<{
    id: string;
    fromStatus: ApplicationStatus | null;
    toStatus: ApplicationStatus;
    changedAt: Date | string;
  }>;
  note_entries: Array<{
    id: string;
    content: string;
    createdAt: Date | string;
  }>;
}

const JOB_DETAIL_SELECT_SQL = `
  SELECT
    j.id,
    j.job_title,
    j.job_url,
    j.status,
    TO_CHAR(j.applied_at, 'YYYY-MM-DD') AS applied_at,
    j.work_mode,
    j.salary_range,
    j.location,
    j.notes,
    j.website_id,
    j.cautioned_at,
    j.caution_reason,
    FALSE AS is_draft,
    j.source,
    j.external_ref,
    j.promoted_at,
    j.archived_at,
    j.created_at,
    j.updated_at,
    c.id AS company_id,
    c.name AS company_name,
    c.industry AS company_industry,
    c.location AS company_location,
    c.notes AS company_notes,
    (
      SELECT COUNT(*)::int
      FROM job_applications jc
      WHERE jc.company_id = c.id AND jc.user_id = j.user_id AND jc.cautioned_at IS NOT NULL
    ) AS company_cautious_application_count,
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
        WHERE w.company_id = c.id AND w.user_id = j.user_id
      ),
      '[]'::json
    ) AS company_websites,
    COALESCE(
      (
        SELECT json_agg(
          json_build_object(
            'id', h.id,
            'companyId', h.company_id,
            'companyName', hc.name,
            'fullName', h.full_name,
            'email', h.email,
            'emails', ${HR_EMAILS_SUBQUERY_SQL},
            'phone', h.phone,
            'phones', ${HR_PHONES_SUBQUERY_SQL},
            'linkedinUrl', h.linkedin_url,
            'roleTitle', h.role_title,
            'notes', h.notes,
            'applicationCount', COALESCE(hr_counts.application_count, 0),
            'cautiousApplicationCount', COALESCE(hr_counts.cautious_application_count, 0),
            'archivedAt', h.archived_at,
            'createdAt', h.created_at,
            'updatedAt', h.updated_at
          )
          ORDER BY jah.is_primary DESC, h.full_name ASC
        )
        FROM job_application_hrs jah
        INNER JOIN hr_contacts h ON h.id = jah.hr_contact_id AND h.user_id = j.user_id
        LEFT JOIN companies hc ON hc.id = h.company_id AND hc.user_id = j.user_id
        LEFT JOIN (
          SELECT
            jah2.hr_contact_id,
            COUNT(*)::int AS application_count,
            COUNT(*) FILTER (WHERE ja2.cautioned_at IS NOT NULL)::int AS cautious_application_count
          FROM job_application_hrs jah2
          INNER JOIN job_applications ja2 ON ja2.id = jah2.job_application_id AND ja2.user_id = $1
          WHERE jah2.hr_contact_id IN (
            SELECT jah3.hr_contact_id
            FROM job_application_hrs jah3
            WHERE jah3.job_application_id = $2
          )
          GROUP BY jah2.hr_contact_id
        ) hr_counts ON hr_counts.hr_contact_id = h.id
        WHERE jah.job_application_id = j.id
      ),
      '[]'::json
    ) AS hr_contacts,
    CASE
      WHEN r.id IS NULL THEN NULL
      ELSE json_build_object(
        'id', r.id,
        'title', r.title,
        'version', r.version,
        'fileName', r.file_name,
        'mimeType', r.mime_type,
        'fileSizeBytes', r.file_size_bytes,
        'driveFileId', r.drive_file_id,
        'driveUrl', r.drive_url,
        'archivedAt', r.archived_at,
        'createdAt', r.created_at
      )
    END AS resume,
    COALESCE(
      (
        SELECT json_agg(
          json_build_object(
            'id', sh.id,
            'fromStatus', sh.from_status,
            'toStatus', sh.to_status,
            'changedAt', sh.changed_at
          )
          ORDER BY sh.changed_at DESC, sh.id DESC
        )
        FROM application_status_history sh
        WHERE sh.job_application_id = j.id
      ),
      '[]'::json
    ) AS status_history,
    COALESCE(
      (
        SELECT json_agg(
          json_build_object(
            'id', n.id,
            'content', n.content,
            'createdAt', n.created_at
          )
          ORDER BY n.created_at DESC, n.id DESC
        )
        FROM job_application_notes n
        WHERE n.job_application_id = j.id AND n.user_id = j.user_id
      ),
      '[]'::json
    ) AS note_entries
  FROM job_applications j
  INNER JOIN companies c ON c.id = j.company_id
  LEFT JOIN resumes r ON r.id = j.resume_id AND r.user_id = j.user_id
  WHERE j.user_id = $1 AND j.id = $2
  LIMIT 1
`;

const DRAFT_DETAIL_SELECT_SQL = `
  SELECT
    j.id,
    j.job_title,
    j.job_url,
    j.status,
    TO_CHAR(j.applied_at, 'YYYY-MM-DD') AS applied_at,
    j.work_mode,
    j.salary_range,
    j.location,
    j.notes,
    j.website_id,
    NULL::timestamptz AS cautioned_at,
    NULL::text AS caution_reason,
    TRUE AS is_draft,
    j.source,
    j.external_ref,
    NULL::timestamptz AS promoted_at,
    j.archived_at,
    j.created_at,
    j.updated_at,
    c.id AS company_id,
    c.name AS company_name,
    c.industry AS company_industry,
    c.location AS company_location,
    c.notes AS company_notes,
    (
      SELECT COUNT(*)::int
      FROM job_applications jc
      WHERE jc.company_id = c.id AND jc.user_id = j.user_id AND jc.cautioned_at IS NOT NULL
    ) AS company_cautious_application_count,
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
        WHERE w.company_id = c.id AND w.user_id = j.user_id
      ),
      '[]'::json
    ) AS company_websites,
    COALESCE(
      (
        SELECT json_agg(
          json_build_object(
            'id', h.id,
            'companyId', h.company_id,
            'companyName', hc.name,
            'fullName', h.full_name,
            'email', h.email,
            'emails', ${HR_EMAILS_SUBQUERY_SQL},
            'phone', h.phone,
            'phones', ${HR_PHONES_SUBQUERY_SQL},
            'linkedinUrl', h.linkedin_url,
            'roleTitle', h.role_title,
            'notes', h.notes,
            'applicationCount', COALESCE(hr_counts.application_count, 0),
            'cautiousApplicationCount', COALESCE(hr_counts.cautious_application_count, 0),
            'archivedAt', h.archived_at,
            'createdAt', h.created_at,
            'updatedAt', h.updated_at
          )
          ORDER BY jah.is_primary DESC, h.full_name ASC
        )
        FROM job_application_draft_hrs jah
        INNER JOIN hr_contacts h ON h.id = jah.hr_contact_id AND h.user_id = j.user_id
        LEFT JOIN companies hc ON hc.id = h.company_id AND hc.user_id = j.user_id
        LEFT JOIN (
          SELECT
            jah2.hr_contact_id,
            COUNT(*)::int AS application_count,
            COUNT(*) FILTER (WHERE ja2.cautioned_at IS NOT NULL)::int AS cautious_application_count
          FROM job_application_hrs jah2
          INNER JOIN job_applications ja2 ON ja2.id = jah2.job_application_id AND ja2.user_id = $1
          WHERE jah2.hr_contact_id IN (
            SELECT jah3.hr_contact_id
            FROM job_application_draft_hrs jah3
            WHERE jah3.draft_id = $2
          )
          GROUP BY jah2.hr_contact_id
        ) hr_counts ON hr_counts.hr_contact_id = h.id
        WHERE jah.draft_id = j.id
      ),
      '[]'::json
    ) AS hr_contacts,
    CASE
      WHEN r.id IS NULL THEN NULL
      ELSE json_build_object(
        'id', r.id,
        'title', r.title,
        'version', r.version,
        'fileName', r.file_name,
        'mimeType', r.mime_type,
        'fileSizeBytes', r.file_size_bytes,
        'driveFileId', r.drive_file_id,
        'driveUrl', r.drive_url,
        'archivedAt', r.archived_at,
        'createdAt', r.created_at
      )
    END AS resume,
    '[]'::json AS status_history,
    '[]'::json AS note_entries
  FROM job_application_drafts j
  INNER JOIN companies c ON c.id = j.company_id
  LEFT JOIN resumes r ON r.id = j.resume_id AND r.user_id = j.user_id
  WHERE j.user_id = $1 AND j.id = $2
  LIMIT 1
`;

function mapJobListRow(row: JobListRow): JobApplicationListItemDto {
  return {
    id: row.id,
    jobTitle: row.job_title,
    jobUrl: row.job_url,
    status: row.status,
    appliedAt: row.applied_at,
    workMode: row.work_mode,
    salaryRange: row.salary_range,
    location: row.location,
    notes: row.notes,
    companyId: row.company_id,
    companyName: row.company_name,
    websiteId: row.website_id,
    websiteUrl: row.website_url,
    hrContacts: Array.isArray(row.hr_contacts) ? row.hr_contacts : [],
    resumeId: row.resume_id,
    resumeTitle: row.resume_title,
    resumeVersion: row.resume_version !== null && row.resume_version !== undefined ? Number(row.resume_version) : null,
    resumeDriveUrl: row.resume_drive_url,
    cautionedAt: row.cautioned_at ? toIsoString(row.cautioned_at) : null,
    cautionReason: row.caution_reason,
    isDraft: Boolean(row.is_draft),
    source: row.source ?? 'web',
    externalRef: row.external_ref ?? null,
    promotedAt: row.promoted_at ? toIsoString(row.promoted_at) : null,
    archivedAt: row.archived_at ? toIsoString(row.archived_at) : null,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at)
  };
}

function mapCautiousMatchRow(row: CautiousMatchRow): CautiousApplicationMatchDto {
  return {
    id: row.id,
    jobTitle: row.job_title,
    companyId: row.company_id,
    companyName: row.company_name,
    status: row.status,
    appliedAt: row.applied_at,
    cautionedAt: toIsoString(row.cautioned_at),
    cautionReason: row.caution_reason,
    archivedAt: row.archived_at ? toIsoString(row.archived_at) : null,
    matchedCompany: Boolean(row.matched_company),
    matchedHrIds: Array.isArray(row.matched_hr_ids) ? row.matched_hr_ids : [],
    hrContacts: Array.isArray(row.hr_contacts) ? row.hr_contacts : []
  };
}

function mapJobDetailRow(row: JobDetailRow): JobApplicationDetailDto {
  const websites = Array.isArray(row.company_websites)
    ? row.company_websites.map(mapWebsiteRow)
    : [];
  const selectedWebsite =
    row.website_id !== null
      ? (websites.find((website) => website.id === row.website_id) ?? null)
      : null;

  const hrContacts: HrContactDto[] = Array.isArray(row.hr_contacts)
    ? row.hr_contacts.map((hr) => {
        const emails = mapHrMethodList(hr.emails, hr.email);
        const phones = mapHrMethodList(hr.phones, hr.phone);
        return {
          ...hr,
          email: emails[0] ?? hr.email,
          emails,
          phone: phones[0] ?? hr.phone,
          phones,
          applicationCount: Number(hr.applicationCount ?? 0),
          cautiousApplicationCount: Number(hr.cautiousApplicationCount ?? 0),
          archivedAt: hr.archivedAt ? toIsoString(hr.archivedAt) : null,
          createdAt: toIsoString(hr.createdAt),
          updatedAt: toIsoString(hr.updatedAt)
        };
      })
    : [];

  const statusHistory: StatusHistoryEntryDto[] = Array.isArray(row.status_history)
    ? row.status_history.map((entry) => ({
        id: entry.id,
        fromStatus: entry.fromStatus,
        toStatus: entry.toStatus,
        changedAt: toIsoString(entry.changedAt)
      }))
    : [];

  const noteEntries: JobApplicationNoteDto[] = Array.isArray(row.note_entries)
    ? row.note_entries.map((entry) => ({
        id: entry.id,
        content: entry.content,
        createdAt: toIsoString(entry.createdAt)
      }))
    : [];

  return {
    id: row.id,
    jobTitle: row.job_title,
    jobUrl: row.job_url,
    status: row.status,
    appliedAt: row.applied_at,
    workMode: row.work_mode,
    salaryRange: row.salary_range,
    location: row.location,
    notes: row.notes,
    company: {
      id: row.company_id,
      name: row.company_name,
      industry: row.company_industry,
      location: row.company_location,
      notes: row.company_notes,
      websites,
      cautiousApplicationCount: Number(row.company_cautious_application_count ?? 0)
    },
    selectedWebsite,
    hrContacts,
    resume: row.resume ? mapResumeRow(row.resume) : null,
    statusHistory,
    noteEntries,
    cautionedAt: row.cautioned_at ? toIsoString(row.cautioned_at) : null,
    cautionReason: row.caution_reason,
    isDraft: Boolean(row.is_draft),
    source: row.source ?? 'web',
    externalRef: row.external_ref ?? null,
    promotedAt: row.promoted_at ? toIsoString(row.promoted_at) : null,
    archivedAt: row.archived_at ? toIsoString(row.archived_at) : null,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at)
  };
}

async function queryJobDetailById(
  db: PgQueryable,
  userId: string,
  jobId: string
): Promise<JobApplicationDetailDto | null> {
  if (!isUuid(userId) || !isUuid(jobId)) {
    return null;
  }
  const result = await db.query<JobDetailRow>(JOB_DETAIL_SELECT_SQL, [userId, jobId]);
  const row = result.rows[0];
  return row ? mapJobDetailRow(row) : null;
}

async function queryDraftDetailById(
  db: PgQueryable,
  userId: string,
  draftId: string
): Promise<JobApplicationDetailDto | null> {
  if (!isUuid(userId) || !isUuid(draftId)) {
    return null;
  }
  const result = await db.query<JobDetailRow>(DRAFT_DETAIL_SELECT_SQL, [userId, draftId]);
  const row = result.rows[0];
  return row ? mapJobDetailRow(row) : null;
}

async function verifyOwnedHrIds(
  client: PoolClient,
  userId: string,
  hrIds: string[]
): Promise<string[]> {
  if (hrIds.length === 0) {
    return [];
  }
  for (const hrId of hrIds) {
    if (!isUuid(hrId)) {
      throw new DomainError('VALIDATION', 'Invalid HR contact identifier.');
    }
  }
  const uniqueIds = Array.from(new Set(hrIds));
  const found = await client.query<{ id: string }>(
    `SELECT id FROM hr_contacts WHERE id = ANY($1::uuid[]) AND user_id = $2`,
    [uniqueIds, userId]
  );
  if (found.rows.length !== uniqueIds.length) {
    throw new DomainError('NOT_FOUND', 'One or more selected HR contacts were not found.');
  }
  return uniqueIds;
}

async function insertJobHrLinks(
  client: PoolClient,
  jobId: string,
  hrIds: string[]
): Promise<void> {
  if (hrIds.length === 0) {
    return;
  }
  const primaryFlags = hrIds.map((_, idx) => idx === 0);
  await client.query(
    `INSERT INTO job_application_hrs (job_application_id, hr_contact_id, is_primary)
     SELECT $1, hr_id, is_primary
     FROM UNNEST($2::uuid[], $3::boolean[]) AS link_row(hr_id, is_primary)`,
    [jobId, hrIds, primaryFlags]
  );
}

async function insertDraftHrLinks(
  client: PoolClient,
  draftId: string,
  hrIds: string[]
): Promise<void> {
  if (hrIds.length === 0) {
    return;
  }
  const primaryFlags = hrIds.map((_, idx) => idx === 0);
  await client.query(
    `INSERT INTO job_application_draft_hrs (draft_id, hr_contact_id, is_primary)
     SELECT $1, hr_id, is_primary
     FROM UNNEST($2::uuid[], $3::boolean[]) AS link_row(hr_id, is_primary)`,
    [draftId, hrIds, primaryFlags]
  );
}

async function assertNoCrossTableExternalRef(
  client: PoolClient,
  table: 'job_applications' | 'job_application_drafts',
  userId: string,
  externalRef: string | null | undefined
): Promise<void> {
  if (!externalRef || externalRef.trim().length === 0) {
    return;
  }
  const found = await client.query<{ id: string }>(
    `SELECT id FROM ${table} WHERE user_id = $1 AND LOWER(external_ref) = LOWER(BTRIM($2)) LIMIT 1`,
    [userId, externalRef]
  );
  if (found.rows.length > 0) {
    throw new DomainError(
      'CONFLICT',
      'A draft or application with this externalRef already exists.'
    );
  }
}

const DRAFT_CONFLICT_MESSAGES: Record<string, string> = {
  job_applications_user_external_ref_uidx:
    'A draft or application with this externalRef already exists.',
  job_application_drafts_user_external_ref_uidx:
    'A draft or application with this externalRef already exists.',
  companies_user_name_lower_uidx:
    'A company with this name already exists. Call GET /api/muse/lookup first and pass companyId.',
  hr_contacts_user_email_lower_uidx:
    'An HR contact with this email already exists. Call GET /api/muse/lookup first and pass hrContactIds.',
  hr_contact_methods_user_email_lower_uidx:
    'An HR contact with this email already exists. Call GET /api/muse/lookup first and pass hrContactIds.',
  company_websites_company_url_uidx:
    'This website URL already exists for the company.'
};

async function insertNewCompanyWithWebsite(
  client: PoolClient,
  userId: string,
  companyInput: CreateCompanyInput
): Promise<{ companyId: string; websiteId: string | null }> {
  const insertedCompany = await client.query<{ id: string }>(
    `INSERT INTO companies (user_id, name, industry, location, notes)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [
      userId,
      companyInput.name,
      companyInput.industry ?? null,
      companyInput.location ?? null,
      companyInput.notes ?? null
    ]
  );
  const companyId = insertedCompany.rows[0]?.id;
  if (!companyId) {
    throw new Error('Failed to create company.');
  }

  let websiteId: string | null = null;
  if (companyInput.websiteUrl && companyInput.websiteUrl.trim().length > 0) {
    const insertedPrimarySite = await client.query<{ id: string }>(
      `INSERT INTO company_websites (user_id, company_id, url, label, is_primary)
       VALUES ($1, $2, $3, $4, TRUE)
       RETURNING id`,
      [userId, companyId, companyInput.websiteUrl.trim(), companyInput.websiteLabel ?? 'main']
    );
    websiteId = insertedPrimarySite.rows[0]?.id ?? null;
  }
  return { companyId, websiteId };
}

async function upsertCompanyWebsiteUrl(
  client: PoolClient,
  userId: string,
  companyId: string,
  websiteUrl: string
): Promise<string | null> {
  const hasAnyWebsite = await client.query<{ id: string }>(
    `SELECT id FROM company_websites WHERE company_id = $1 AND user_id = $2 LIMIT 1`,
    [companyId, userId]
  );
  const insertedSite = await client.query<{ id: string }>(
    `INSERT INTO company_websites (user_id, company_id, url, label, is_primary)
     VALUES ($1, $2, $3, 'main', $4)
     ON CONFLICT (company_id, LOWER(url)) DO UPDATE
     SET url = EXCLUDED.url
     RETURNING id`,
    [userId, companyId, websiteUrl.trim(), hasAnyWebsite.rows.length === 0]
  );
  return insertedSite.rows[0]?.id ?? null;
}

async function insertInlineResume(
  client: PoolClient,
  userId: string,
  resumeInput: CreateResumeInput
): Promise<string | null> {
  const inlineFileName = resumeInput.fileName ?? resumeInput.title;
  const inlineBaseFileName = extractBaseFileName(inlineFileName);
  const maxVersionResult = await client.query<{ max_version: number }>(
    `SELECT COALESCE(MAX(version), 0)::int AS max_version
     FROM resumes
     WHERE user_id = $1 AND LOWER(base_file_name) = LOWER($2)`,
    [userId, inlineBaseFileName]
  );
  const nextVersion = Number(maxVersionResult.rows[0]?.max_version ?? 0) + 1;
  const insertedResume = await client.query<{ id: string }>(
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
     RETURNING id`,
    [
      userId,
      resumeInput.title,
      nextVersion,
      inlineBaseFileName,
      inlineFileName,
      resumeInput.mimeType ?? 'application/pdf',
      resumeInput.fileSizeBytes ?? 0,
      resumeInput.driveFileId ?? null,
      resumeInput.driveUrl
    ]
  );
  return insertedResume.rows[0]?.id ?? null;
}

async function insertNewHrContacts(
  client: PoolClient,
  userId: string,
  companyId: string,
  newHrs: Omit<CreateHrContactInput, 'companyId'>[]
): Promise<string[]> {
  const createdIds: string[] = [];
  for (const hrInput of newHrs) {
    const emails = mapHrMethodList(hrInput.emails, hrInput.email);
    const phones = mapHrMethodList(hrInput.phones, hrInput.phone);
    const insertedHr = await client.query<{ id: string }>(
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
        companyId,
        hrInput.fullName,
        emails[0] ?? null,
        phones[0] ?? null,
        hrInput.linkedinUrl ?? null,
        hrInput.roleTitle ?? null,
        hrInput.notes ?? null
      ]
    );
    const hrId = insertedHr.rows[0]?.id;
    if (hrId) {
      await replaceHrContactMethods(client, userId, hrId, 'email', emails);
      await replaceHrContactMethods(client, userId, hrId, 'phone', phones);
      createdIds.push(hrId);
    }
  }
  return createdIds;
}

function getOrderByClause(
  sort: JobApplicationFilters['sort'],
  archived?: boolean,
  isDraft?: boolean
): string {
  if (sort === 'company') {
    return 'ORDER BY c.name ASC, j.applied_at DESC, j.created_at DESC, j.id DESC';
  }
  if (sort === 'status') {
    return 'ORDER BY j.status ASC, j.applied_at DESC, j.created_at DESC, j.id DESC';
  }
  if (archived) {
    return isDraft
      ? 'ORDER BY j.archived_at DESC, j.updated_at DESC, j.created_at DESC, j.id DESC'
      : 'ORDER BY j.archived_at DESC, j.applied_at DESC, j.created_at DESC, j.id DESC';
  }
  if (isDraft) {
    return 'ORDER BY j.updated_at DESC, j.created_at DESC, j.id DESC';
  }
  return 'ORDER BY j.applied_at DESC, j.created_at DESC, j.id DESC';
}

const JOB_LIST_SELECT_COLUMNS = `
  j.id,
  j.job_title,
  j.job_url,
  j.status,
  TO_CHAR(j.applied_at, 'YYYY-MM-DD') AS applied_at,
  j.work_mode,
  j.salary_range,
  j.location,
  j.notes,
  j.company_id,
  c.name AS company_name,
  j.website_id,
  w.url AS website_url,
  COALESCE(
    (
      SELECT json_agg(
        json_build_object(
          'id', h.id,
          'fullName', h.full_name,
          'roleTitle', h.role_title,
          'email', h.email
        )
        ORDER BY jah.is_primary DESC, h.full_name ASC
      )
      FROM job_application_hrs jah
      INNER JOIN hr_contacts h ON h.id = jah.hr_contact_id
      WHERE jah.job_application_id = j.id AND h.user_id = j.user_id
    ),
    '[]'::json
  ) AS hr_contacts,
  j.resume_id,
  r.title AS resume_title,
  r.version AS resume_version,
  r.drive_url AS resume_drive_url,
  j.cautioned_at,
  j.caution_reason,
  FALSE AS is_draft,
  j.source,
  j.external_ref,
  j.promoted_at,
  j.archived_at,
  j.created_at,
  j.updated_at
`;

const DRAFT_LIST_SELECT_COLUMNS = `
  j.id,
  j.job_title,
  j.job_url,
  j.status,
  TO_CHAR(j.applied_at, 'YYYY-MM-DD') AS applied_at,
  j.work_mode,
  j.salary_range,
  j.location,
  j.notes,
  j.company_id,
  c.name AS company_name,
  j.website_id,
  w.url AS website_url,
  COALESCE(
    (
      SELECT json_agg(
        json_build_object(
          'id', h.id,
          'fullName', h.full_name,
          'roleTitle', h.role_title,
          'email', h.email
        )
        ORDER BY jah.is_primary DESC, h.full_name ASC
      )
      FROM job_application_draft_hrs jah
      INNER JOIN hr_contacts h ON h.id = jah.hr_contact_id
      WHERE jah.draft_id = j.id AND h.user_id = j.user_id
    ),
    '[]'::json
  ) AS hr_contacts,
  j.resume_id,
  r.title AS resume_title,
  r.version AS resume_version,
  r.drive_url AS resume_drive_url,
  NULL::timestamptz AS cautioned_at,
  NULL::text AS caution_reason,
  TRUE AS is_draft,
  j.source,
  j.external_ref,
  NULL::timestamptz AS promoted_at,
  j.archived_at,
  j.created_at,
  j.updated_at
`;

function buildJobListWhere(
  userId: string,
  filters?: JobApplicationFilters
): { whereClause: string; params: unknown[]; isArchived: boolean } {
  const params: unknown[] = [userId];
  const isArchived = filters?.archived === true;
  const whereParts = [
    'j.user_id = $1',
    isArchived ? 'j.archived_at IS NOT NULL' : 'j.archived_at IS NULL'
  ];

  if (filters?.status !== undefined) {
    params.push(filters.status);
    whereParts.push(`j.status = $${params.length}`);
  }
  if (filters?.companyId !== undefined) {
    params.push(filters.companyId);
    whereParts.push(`j.company_id = $${params.length}`);
  }
  if (filters?.cautious === true) {
    whereParts.push('j.cautioned_at IS NOT NULL');
  } else if (filters?.cautious === false) {
    whereParts.push('j.cautioned_at IS NULL');
  }
  if (filters?.query && filters.query.trim().length > 0) {
    params.push(`%${filters.query.trim()}%`);
    const idx = params.length;
    whereParts.push(
      `(
        j.job_title ILIKE $${idx}
        OR c.name ILIKE $${idx}
        OR j.location ILIKE $${idx}
        OR j.job_url ILIKE $${idx}
        OR j.notes ILIKE $${idx}
        OR j.caution_reason ILIKE $${idx}
        OR EXISTS (
          SELECT 1
          FROM job_application_notes n2
          WHERE n2.job_application_id = j.id
            AND n2.user_id = j.user_id
            AND n2.content ILIKE $${idx}
        )
        OR w.url ILIKE $${idx}
        OR EXISTS (
          SELECT 1
          FROM job_application_hrs jah2
          INNER JOIN hr_contacts h2 ON h2.id = jah2.hr_contact_id
          WHERE jah2.job_application_id = j.id
            AND h2.user_id = j.user_id
            AND (
              h2.full_name ILIKE $${idx}
              OR h2.email ILIKE $${idx}
              OR h2.phone ILIKE $${idx}
              OR EXISTS (
                SELECT 1
                FROM hr_contact_methods hm2
                WHERE hm2.hr_contact_id = h2.id
                  AND hm2.value ILIKE $${idx}
              )
            )
        )
      )`
    );
  }

  return { whereClause: whereParts.join(' AND '), params, isArchived };
}

function buildDraftListWhere(
  userId: string,
  filters?: JobApplicationFilters
): { whereClause: string; params: unknown[]; isArchived: boolean } {
  const params: unknown[] = [userId];
  const isArchived = filters?.archived === true;
  const whereParts = [
    'j.user_id = $1',
    isArchived ? 'j.archived_at IS NOT NULL' : 'j.archived_at IS NULL'
  ];

  if (filters?.status !== undefined) {
    params.push(filters.status);
    whereParts.push(`j.status = $${params.length}`);
  }
  if (filters?.companyId !== undefined) {
    params.push(filters.companyId);
    whereParts.push(`j.company_id = $${params.length}`);
  }
  if (filters?.query && filters.query.trim().length > 0) {
    params.push(`%${filters.query.trim()}%`);
    const idx = params.length;
    whereParts.push(
      `(
        j.job_title ILIKE $${idx}
        OR c.name ILIKE $${idx}
        OR j.location ILIKE $${idx}
        OR j.job_url ILIKE $${idx}
        OR j.notes ILIKE $${idx}
        OR w.url ILIKE $${idx}
        OR EXISTS (
          SELECT 1
          FROM job_application_draft_hrs jah2
          INNER JOIN hr_contacts h2 ON h2.id = jah2.hr_contact_id
          WHERE jah2.draft_id = j.id
            AND h2.user_id = j.user_id
            AND (
              h2.full_name ILIKE $${idx}
              OR h2.email ILIKE $${idx}
              OR h2.phone ILIKE $${idx}
              OR EXISTS (
                SELECT 1
                FROM hr_contact_methods hm2
                WHERE hm2.hr_contact_id = h2.id
                  AND hm2.value ILIKE $${idx}
              )
            )
        )
      )`
    );
  }

  return { whereClause: whereParts.join(' AND '), params, isArchived };
}

export class PgJobApplicationRepository implements JobApplicationRepository {
  constructor(private readonly pool: Pool | null) {}

  async listByUser(
    userId: string,
    filters?: JobApplicationFilters
  ): Promise<JobApplicationListItemDto[]> {
    if (!isUuid(userId)) {
      return [];
    }
    if (filters?.companyId !== undefined && !isUuid(filters.companyId)) {
      return [];
    }

    const db = requirePool(this.pool);
    const isDraft = filters?.draft === true;
    if (isDraft && filters?.cautious === true) {
      return [];
    }
    const { whereClause, params, isArchived } = isDraft
      ? buildDraftListWhere(userId, filters)
      : buildJobListWhere(userId, filters);
    const tableName = isDraft ? 'job_application_drafts' : 'job_applications';
    const selectColumns = isDraft ? DRAFT_LIST_SELECT_COLUMNS : JOB_LIST_SELECT_COLUMNS;

    const result = await db.query<JobListRow>(
      `SELECT ${selectColumns}
       FROM ${tableName} j
       INNER JOIN companies c ON c.id = j.company_id
       LEFT JOIN company_websites w ON w.id = j.website_id
       LEFT JOIN resumes r ON r.id = j.resume_id
       WHERE ${whereClause}
       ${getOrderByClause(filters?.sort, isArchived, isDraft)}`,
      params
    );

    return result.rows.map(mapJobListRow);
  }

  async listPageByUser(
    userId: string,
    filters: JobApplicationFilters,
    pagination: PaginationParams
  ): Promise<PaginatedResponseDto<JobApplicationListItemDto>> {
    if (!isUuid(userId) || (filters.companyId !== undefined && !isUuid(filters.companyId))) {
      return {
        items: [],
        total: 0,
        page: 1,
        limit: pagination.limit,
        totalPages: 1
      };
    }

    const isDraft = filters.draft === true;
    if (isDraft && filters.cautious === true) {
      return {
        items: [],
        total: 0,
        page: 1,
        limit: pagination.limit,
        totalPages: 1
      };
    }

    const db = requirePool(this.pool);
    const { whereClause, params, isArchived } = isDraft
      ? buildDraftListWhere(userId, filters)
      : buildJobListWhere(userId, filters);
    const tableName = isDraft ? 'job_application_drafts' : 'job_applications';
    const selectColumns = isDraft ? DRAFT_LIST_SELECT_COLUMNS : JOB_LIST_SELECT_COLUMNS;

    const countResult = await db.query<{ total_count: number }>(
      `SELECT COUNT(*)::int AS total_count
       FROM ${tableName} j
       INNER JOIN companies c ON c.id = j.company_id
       LEFT JOIN company_websites w ON w.id = j.website_id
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

    const result = await db.query<JobListRow>(
      `SELECT ${selectColumns}
       FROM ${tableName} j
       INNER JOIN companies c ON c.id = j.company_id
       LEFT JOIN company_websites w ON w.id = j.website_id
       LEFT JOIN resumes r ON r.id = j.resume_id
       WHERE ${whereClause}
       ${getOrderByClause(filters.sort, isArchived, isDraft)}
       LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
      pageParams
    );

    return {
      items: result.rows.map(mapJobListRow),
      total: meta.total,
      page: meta.page,
      limit: meta.limit,
      totalPages: meta.totalPages
    };
  }

  async findDetailById(userId: string, jobId: string): Promise<JobApplicationDetailDto | null> {
    const db = requirePool(this.pool);
    const live = await queryJobDetailById(db, userId, jobId);
    if (live) {
      return live;
    }
    return queryDraftDetailById(db, userId, jobId);
  }

  async findCautiousMatches(
    userId: string,
    params: CautionLookupParams
  ): Promise<CautiousApplicationMatchDto[]> {
    if (!isUuid(userId)) {
      return [];
    }

    const companyId = params.companyId && isUuid(params.companyId) ? params.companyId : null;
    const companyName = params.companyName?.trim() || null;
    const hrIds = (params.hrIds ?? []).filter(isUuid);

    if (!companyId && !companyName && hrIds.length === 0) {
      return [];
    }

    const db = requirePool(this.pool);
    const result = await db.query<CautiousMatchRow>(
      `SELECT
         j.id,
         j.job_title,
         j.company_id,
         c.name AS company_name,
         j.status,
         TO_CHAR(j.applied_at, 'YYYY-MM-DD') AS applied_at,
         j.cautioned_at,
         j.caution_reason,
         j.archived_at,
         (
           ($2::uuid IS NOT NULL AND j.company_id = $2::uuid)
           OR ($3::text IS NOT NULL AND LOWER(c.name) = LOWER(BTRIM($3::text)))
         ) AS matched_company,
         COALESCE(
           (
             SELECT ARRAY_AGG(jah_m.hr_contact_id ORDER BY jah_m.is_primary DESC, jah_m.hr_contact_id ASC)
             FROM job_application_hrs jah_m
             WHERE jah_m.job_application_id = j.id
               AND CARDINALITY($4::uuid[]) > 0
               AND jah_m.hr_contact_id = ANY($4::uuid[])
           ),
           ARRAY[]::uuid[]
         ) AS matched_hr_ids,
         COALESCE(
           (
             SELECT json_agg(
               json_build_object(
                 'id', h.id,
                 'fullName', h.full_name,
                 'roleTitle', h.role_title,
                 'email', h.email
               )
               ORDER BY jah.is_primary DESC, h.full_name ASC
             )
             FROM job_application_hrs jah
             INNER JOIN hr_contacts h ON h.id = jah.hr_contact_id AND h.user_id = j.user_id
             WHERE jah.job_application_id = j.id
           ),
           '[]'::json
         ) AS hr_contacts
       FROM job_applications j
       INNER JOIN companies c ON c.id = j.company_id
       WHERE j.user_id = $1
         AND j.cautioned_at IS NOT NULL
         AND (
           ($2::uuid IS NOT NULL AND j.company_id = $2::uuid)
           OR ($3::text IS NOT NULL AND LOWER(c.name) = LOWER(BTRIM($3::text)))
           OR (
             CARDINALITY($4::uuid[]) > 0
             AND EXISTS (
               SELECT 1
               FROM job_application_hrs jah_f
               WHERE jah_f.job_application_id = j.id
                 AND jah_f.hr_contact_id = ANY($4::uuid[])
             )
           )
         )
       ORDER BY j.cautioned_at DESC, j.applied_at DESC, j.id DESC`,
      [userId, companyId, companyName, hrIds]
    );

    return result.rows.map(mapCautiousMatchRow);
  }

  async createAtomic(
    userId: string,
    input: CreateJobApplicationInput,
    options?: CreateJobApplicationOptions
  ): Promise<JobApplicationDetailDto> {
    const db = requirePool(this.pool);
    const isDraft = options?.isDraft ?? input.isDraft ?? false;
    const source: JobApplicationSource = options?.source ?? 'web';
    const externalRef =
      options?.externalRef !== undefined ? options.externalRef : (input.externalRef ?? null);

    try {
      return await withTransaction(db, async (client) => {
        let resolvedCompanyId: string;
        let resolvedWebsiteId: string | null = null;

        if (input.companyId) {
          if (!isUuid(input.companyId)) {
            throw new DomainError('VALIDATION', 'Invalid companyId.');
          }
          const existingCompany = await client.query<{ id: string }>(
            `SELECT id FROM companies WHERE id = $1 AND user_id = $2 LIMIT 1`,
            [input.companyId, userId]
          );
          if (existingCompany.rows.length === 0) {
            throw new DomainError('NOT_FOUND', 'Selected company not found.');
          }
          resolvedCompanyId = input.companyId;
        } else if (input.newCompany) {
          const createdCompany = await insertNewCompanyWithWebsite(
            client,
            userId,
            input.newCompany
          );
          resolvedCompanyId = createdCompany.companyId;
          resolvedWebsiteId = createdCompany.websiteId;
        } else {
          throw new DomainError('VALIDATION', 'Company selection or newCompany is required.');
        }

        if (input.newWebsiteUrl && input.newWebsiteUrl.trim().length > 0) {
          const siteId = await upsertCompanyWebsiteUrl(
            client,
            userId,
            resolvedCompanyId,
            input.newWebsiteUrl
          );
          resolvedWebsiteId = siteId ?? resolvedWebsiteId;
        } else if (input.websiteId) {
          if (!isUuid(input.websiteId)) {
            throw new DomainError('VALIDATION', 'Invalid websiteId.');
          }
          const siteCheck = await client.query<{ id: string }>(
            `SELECT id FROM company_websites WHERE id = $1 AND company_id = $2 AND user_id = $3 LIMIT 1`,
            [input.websiteId, resolvedCompanyId, userId]
          );
          if (siteCheck.rows.length === 0) {
            throw new DomainError('NOT_FOUND', 'Selected company website not found.');
          }
          resolvedWebsiteId = input.websiteId;
        }

        let resolvedResumeId: string | null = null;
        if (input.resumeId) {
          if (!isUuid(input.resumeId)) {
            throw new DomainError('VALIDATION', 'Invalid resumeId.');
          }
          const resumeCheck = await client.query<{ id: string }>(
            `SELECT id FROM resumes WHERE id = $1 AND user_id = $2 LIMIT 1`,
            [input.resumeId, userId]
          );
          if (resumeCheck.rows.length === 0) {
            throw new DomainError('NOT_FOUND', 'Selected resume not found.');
          }
          resolvedResumeId = input.resumeId;
        } else if (input.newResume && input.newResume.driveUrl) {
          resolvedResumeId = await insertInlineResume(client, userId, input.newResume);
        }

        const resolvedHrIds = await verifyOwnedHrIds(client, userId, input.hrContactIds ?? []);
        const createdHrIds = await insertNewHrContacts(
          client,
          userId,
          resolvedCompanyId,
          input.newHrContacts ?? []
        );
        for (const hrId of createdHrIds) {
          if (!resolvedHrIds.includes(hrId)) {
            resolvedHrIds.push(hrId);
          }
        }

        const initialStatus: ApplicationStatus = input.status ?? (isDraft ? 'SAVED' : 'APPLIED');
        if (isDraft) {
          await assertNoCrossTableExternalRef(client, 'job_applications', userId, externalRef);
          const insertedDraft = await client.query<{ id: string }>(
            `INSERT INTO job_application_drafts (
               user_id,
               company_id,
               website_id,
               resume_id,
               job_title,
               job_url,
               status,
               applied_at,
               salary_range,
               work_mode,
               location,
               notes,
               source,
               external_ref
             )
             VALUES (
               $1,
               $2,
               $3,
               $4,
               $5,
               $6,
               $7,
               COALESCE($8::date, CURRENT_DATE),
               $9,
               $10,
               $11,
               $12,
               $13,
               $14
             )
             RETURNING id`,
            [
              userId,
              resolvedCompanyId,
              resolvedWebsiteId,
              resolvedResumeId,
              input.jobTitle,
              input.jobUrl ?? null,
              initialStatus,
              input.appliedAt ?? null,
              input.salaryRange ?? null,
              input.workMode ?? null,
              input.location ?? null,
              input.notes ?? null,
              source,
              externalRef
            ]
          );
          const createdDraftId = insertedDraft.rows[0]?.id;
          if (!createdDraftId) {
            throw new Error('Failed to create draft application.');
          }
          await insertDraftHrLinks(client, createdDraftId, resolvedHrIds);
          const detail = await queryDraftDetailById(client, userId, createdDraftId);
          if (!detail) {
            throw new Error('Created draft application could not be loaded.');
          }
          return detail;
        }

        await assertNoCrossTableExternalRef(client, 'job_application_drafts', userId, externalRef);
        const insertedJob = await client.query<{ id: string }>(
          `INSERT INTO job_applications (
             user_id,
             company_id,
             website_id,
             resume_id,
             job_title,
             job_url,
             status,
             applied_at,
             salary_range,
             work_mode,
             location,
             notes,
             source,
             external_ref
           )
           VALUES (
             $1,
             $2,
             $3,
             $4,
             $5,
             $6,
             $7,
             COALESCE($8::date, CURRENT_DATE),
             $9,
             $10,
             $11,
             $12,
             $13,
             $14
           )
           RETURNING id`,
          [
            userId,
            resolvedCompanyId,
            resolvedWebsiteId,
            resolvedResumeId,
            input.jobTitle,
            input.jobUrl ?? null,
            initialStatus,
            input.appliedAt ?? null,
            input.salaryRange ?? null,
            input.workMode ?? null,
            input.location ?? null,
            input.notes ?? null,
            source,
            externalRef
          ]
        );
        const createdJobId = insertedJob.rows[0]?.id;
        if (!createdJobId) {
          throw new Error('Failed to create job application.');
        }

        await insertJobHrLinks(client, createdJobId, resolvedHrIds);
        await client.query(
          `INSERT INTO application_status_history (job_application_id, from_status, to_status)
           VALUES ($1, NULL, $2)`,
          [createdJobId, initialStatus]
        );
        if (input.notes && input.notes.trim().length > 0) {
          await client.query(
            `INSERT INTO job_application_notes (job_application_id, user_id, content)
             VALUES ($1, $2, $3)`,
            [createdJobId, userId, input.notes.trim()]
          );
        }

        const detail = await queryJobDetailById(client, userId, createdJobId);
        if (!detail) {
          throw new Error('Created job application could not be loaded.');
        }
        return detail;
      });
    } catch (error) {
      throwMappedPgError(
        error,
        'Duplicate company or HR contact conflict occurred.',
        DRAFT_CONFLICT_MESSAGES
      );
    }
  }

  async updateStatus(
    userId: string,
    jobId: string,
    nextStatus: ApplicationStatus
  ): Promise<JobApplicationDetailDto | null> {
    if (!isUuid(userId) || !isUuid(jobId)) {
      return null;
    }
    const db = requirePool(this.pool);
    return withTransaction(db, async (client) => {
      const currentRes = await client.query<{
        id: string;
        status: ApplicationStatus;
      }>(
        `SELECT id, status
         FROM job_applications
         WHERE id = $1 AND user_id = $2
         FOR UPDATE`,
        [jobId, userId]
      );
      const currentRow = currentRes.rows[0];
      if (!currentRow) {
        const draftCheck = await client.query<{ id: string }>(
          `SELECT id FROM job_application_drafts WHERE id = $1 AND user_id = $2 LIMIT 1`,
          [jobId, userId]
        );
        if (draftCheck.rows.length > 0) {
          throw new DomainError(
            'CONFLICT',
            'Move this draft to applications before updating its status.'
          );
        }
        return null;
      }

      if (currentRow.status !== nextStatus) {
        await client.query(
          `UPDATE job_applications
           SET status = $3, updated_at = NOW()
           WHERE id = $1 AND user_id = $2`,
          [jobId, userId, nextStatus]
        );
        await client.query(
          `INSERT INTO application_status_history (job_application_id, from_status, to_status)
           VALUES ($1, $2, $3)`,
          [jobId, currentRow.status, nextStatus]
        );
      }

      return queryJobDetailById(client, userId, jobId);
    });
  }

  async addNote(
    userId: string,
    jobId: string,
    content: string
  ): Promise<JobApplicationDetailDto | null> {
    if (!isUuid(userId) || !isUuid(jobId)) {
      return null;
    }
    const db = requirePool(this.pool);
    return withTransaction(db, async (client) => {
      const existingRes = await client.query<{ id: string }>(
        `SELECT id
         FROM job_applications
         WHERE id = $1 AND user_id = $2
         FOR UPDATE`,
        [jobId, userId]
      );
      if (existingRes.rows.length === 0) {
        return null;
      }
      await client.query(
        `INSERT INTO job_application_notes (job_application_id, user_id, content)
         VALUES ($1, $2, $3)`,
        [jobId, userId, content]
      );
      await client.query(
        `UPDATE job_applications
         SET updated_at = NOW()
         WHERE id = $1 AND user_id = $2`,
        [jobId, userId]
      );
      return queryJobDetailById(client, userId, jobId);
    });
  }

  async update(
    userId: string,
    jobId: string,
    input: UpdateJobApplicationInput
  ): Promise<JobApplicationDetailDto | null> {
    if (!isUuid(userId) || !isUuid(jobId)) {
      return null;
    }
    const db = requirePool(this.pool);
    try {
      return await withTransaction(db, async (client) => {
        const currentRes = await client.query<{ id: string; company_id: string }>(
          `SELECT id, company_id
           FROM job_applications
           WHERE id = $1 AND user_id = $2
           FOR UPDATE`,
          [jobId, userId]
        );
        const currentRow = currentRes.rows[0];
        if (!currentRow) {
          return null;
        }

        if (input.websiteId !== undefined && input.websiteId !== null) {
          if (!isUuid(input.websiteId)) {
            throw new DomainError('VALIDATION', 'Invalid websiteId.');
          }
          const siteCheck = await client.query<{ id: string }>(
            `SELECT id FROM company_websites WHERE id = $1 AND company_id = $2 AND user_id = $3 LIMIT 1`,
            [input.websiteId, currentRow.company_id, userId]
          );
          if (siteCheck.rows.length === 0) {
            throw new DomainError('NOT_FOUND', 'Selected company website not found.');
          }
        }

        if (input.resumeId !== undefined && input.resumeId !== null) {
          if (!isUuid(input.resumeId)) {
            throw new DomainError('VALIDATION', 'Invalid resumeId.');
          }
          const resumeCheck = await client.query<{ id: string }>(
            `SELECT id FROM resumes WHERE id = $1 AND user_id = $2 LIMIT 1`,
            [input.resumeId, userId]
          );
          if (resumeCheck.rows.length === 0) {
            throw new DomainError('NOT_FOUND', 'Selected resume not found.');
          }
        }

        const setParts: string[] = [];
        const params: unknown[] = [userId, jobId];

        if (input.jobTitle !== undefined) {
          params.push(input.jobTitle);
          setParts.push(`job_title = $${params.length}`);
        }
        if (input.jobUrl !== undefined) {
          params.push(input.jobUrl);
          setParts.push(`job_url = $${params.length}`);
        }
        if (input.appliedAt !== undefined) {
          params.push(input.appliedAt);
          setParts.push(`applied_at = $${params.length}::date`);
        }
        if (input.salaryRange !== undefined) {
          params.push(input.salaryRange);
          setParts.push(`salary_range = $${params.length}`);
        }
        if (input.workMode !== undefined) {
          params.push(input.workMode);
          setParts.push(`work_mode = $${params.length}`);
        }
        if (input.location !== undefined) {
          params.push(input.location);
          setParts.push(`location = $${params.length}`);
        }
        if (input.notes !== undefined) {
          params.push(input.notes);
          setParts.push(`notes = $${params.length}`);
        }
        if (input.websiteId !== undefined) {
          params.push(input.websiteId);
          setParts.push(`website_id = $${params.length}`);
        }
        if (input.resumeId !== undefined) {
          params.push(input.resumeId);
          setParts.push(`resume_id = $${params.length}`);
        }

        if (setParts.length > 0 || input.hrContactIds !== undefined) {
          setParts.push('updated_at = NOW()');
          await client.query(
            `UPDATE job_applications
             SET ${setParts.join(', ')}
             WHERE user_id = $1 AND id = $2`,
            params
          );
        }

        if (input.hrContactIds !== undefined) {
          const verifiedHrIds = await verifyOwnedHrIds(client, userId, input.hrContactIds);
          await client.query(
            `DELETE FROM job_application_hrs WHERE job_application_id = $1`,
            [jobId]
          );
          await insertJobHrLinks(client, jobId, verifiedHrIds);
        }

        return queryJobDetailById(client, userId, jobId);
      });
    } catch (error) {
      throwMappedPgError(error, 'Conflict while updating job application.');
    }
  }

  async updateDraft(
    userId: string,
    jobId: string,
    input: UpdateDraftJobApplicationInput
  ): Promise<JobApplicationDetailDto | null> {
    if (!isUuid(userId) || !isUuid(jobId)) {
      return null;
    }
    const db = requirePool(this.pool);
    try {
      return await withTransaction(db, async (client) => {
        const currentRes = await client.query<{
          id: string;
          company_id: string;
          website_id: string | null;
          archived_at: Date | null;
        }>(
          `SELECT id, company_id, website_id, archived_at
           FROM job_application_drafts
           WHERE id = $1 AND user_id = $2
           FOR UPDATE`,
          [jobId, userId]
        );
        const currentRow = currentRes.rows[0];
        if (!currentRow) {
          const liveCheck = await client.query<{ id: string }>(
            `SELECT id FROM job_applications WHERE id = $1 AND user_id = $2 LIMIT 1`,
            [jobId, userId]
          );
          if (liveCheck.rows.length > 0) {
            throw new DomainError(
              'CONFLICT',
              'Application has already been moved out of drafts.'
            );
          }
          return null;
        }
        if (currentRow.archived_at !== null) {
          throw new DomainError(
            'CONFLICT',
            'Restore this archived draft before updating it.'
          );
        }

        let resolvedCompanyId = currentRow.company_id;
        let companyChanged = false;
        let createdCompanyWebsiteId: string | null = null;

        if (input.companyId !== undefined) {
          if (!isUuid(input.companyId)) {
            throw new DomainError('VALIDATION', 'Invalid companyId.');
          }
          const existingCompany = await client.query<{ id: string }>(
            `SELECT id FROM companies WHERE id = $1 AND user_id = $2 LIMIT 1`,
            [input.companyId, userId]
          );
          if (existingCompany.rows.length === 0) {
            throw new DomainError('NOT_FOUND', 'Selected company not found.');
          }
          companyChanged = input.companyId !== currentRow.company_id;
          resolvedCompanyId = input.companyId;
        } else if (input.newCompany !== undefined) {
          const createdCompany = await insertNewCompanyWithWebsite(
            client,
            userId,
            input.newCompany
          );
          companyChanged = true;
          resolvedCompanyId = createdCompany.companyId;
          createdCompanyWebsiteId = createdCompany.websiteId;
        }

        let shouldUpdateWebsite = false;
        let resolvedWebsiteId: string | null = currentRow.website_id;
        if (input.newWebsiteUrl && input.newWebsiteUrl.trim().length > 0) {
          resolvedWebsiteId = await upsertCompanyWebsiteUrl(
            client,
            userId,
            resolvedCompanyId,
            input.newWebsiteUrl
          );
          shouldUpdateWebsite = true;
        } else if (input.websiteId !== undefined) {
          if (input.websiteId !== null) {
            if (!isUuid(input.websiteId)) {
              throw new DomainError('VALIDATION', 'Invalid websiteId.');
            }
            const siteCheck = await client.query<{ id: string }>(
              `SELECT id FROM company_websites WHERE id = $1 AND company_id = $2 AND user_id = $3 LIMIT 1`,
              [input.websiteId, resolvedCompanyId, userId]
            );
            if (siteCheck.rows.length === 0) {
              throw new DomainError('NOT_FOUND', 'Selected company website not found.');
            }
          }
          resolvedWebsiteId = input.websiteId;
          shouldUpdateWebsite = true;
        } else if (companyChanged) {
          resolvedWebsiteId = createdCompanyWebsiteId;
          shouldUpdateWebsite = true;
        }

        let shouldUpdateResume = false;
        let resolvedResumeId: string | null = null;
        if (input.resumeId !== undefined) {
          if (input.resumeId !== null) {
            if (!isUuid(input.resumeId)) {
              throw new DomainError('VALIDATION', 'Invalid resumeId.');
            }
            const resumeCheck = await client.query<{ id: string }>(
              `SELECT id FROM resumes WHERE id = $1 AND user_id = $2 LIMIT 1`,
              [input.resumeId, userId]
            );
            if (resumeCheck.rows.length === 0) {
              throw new DomainError('NOT_FOUND', 'Selected resume not found.');
            }
          }
          resolvedResumeId = input.resumeId;
          shouldUpdateResume = true;
        } else if (input.newResume && input.newResume.driveUrl) {
          resolvedResumeId = await insertInlineResume(client, userId, input.newResume);
          shouldUpdateResume = true;
        }

        const setParts: string[] = [];
        const params: unknown[] = [userId, jobId];

        if (companyChanged) {
          params.push(resolvedCompanyId);
          setParts.push(`company_id = $${params.length}`);
        }
        if (shouldUpdateWebsite) {
          params.push(resolvedWebsiteId);
          setParts.push(`website_id = $${params.length}`);
        }
        if (shouldUpdateResume) {
          params.push(resolvedResumeId);
          setParts.push(`resume_id = $${params.length}`);
        }
        if (input.jobTitle !== undefined) {
          params.push(input.jobTitle);
          setParts.push(`job_title = $${params.length}`);
        }
        if (input.jobUrl !== undefined) {
          params.push(input.jobUrl);
          setParts.push(`job_url = $${params.length}`);
        }
        if (input.status !== undefined) {
          params.push(input.status);
          setParts.push(`status = $${params.length}`);
        }
        if (input.appliedAt !== undefined) {
          params.push(input.appliedAt);
          setParts.push(`applied_at = $${params.length}::date`);
        }
        if (input.salaryRange !== undefined) {
          params.push(input.salaryRange);
          setParts.push(`salary_range = $${params.length}`);
        }
        if (input.workMode !== undefined) {
          params.push(input.workMode);
          setParts.push(`work_mode = $${params.length}`);
        }
        if (input.location !== undefined) {
          params.push(input.location);
          setParts.push(`location = $${params.length}`);
        }
        if (input.notes !== undefined) {
          params.push(input.notes);
          setParts.push(`notes = $${params.length}`);
        }
        if (input.externalRef !== undefined) {
          await assertNoCrossTableExternalRef(client, 'job_applications', userId, input.externalRef);
          params.push(input.externalRef);
          setParts.push(`external_ref = $${params.length}`);
        }

        const createdHrIds =
          input.newHrContacts && input.newHrContacts.length > 0
            ? await insertNewHrContacts(client, userId, resolvedCompanyId, input.newHrContacts)
            : [];

        if (input.hrContactIds !== undefined) {
          const verifiedHrIds = await verifyOwnedHrIds(client, userId, input.hrContactIds);
          for (const hrId of createdHrIds) {
            if (!verifiedHrIds.includes(hrId)) {
              verifiedHrIds.push(hrId);
            }
          }
          await client.query(
            `DELETE FROM job_application_draft_hrs WHERE draft_id = $1`,
            [jobId]
          );
          await insertDraftHrLinks(client, jobId, verifiedHrIds);
        } else if (createdHrIds.length > 0) {
          const existingHrRes = await client.query<{ hr_contact_id: string }>(
            `SELECT hr_contact_id
             FROM job_application_draft_hrs
             WHERE draft_id = $1
             ORDER BY is_primary DESC, created_at ASC`,
            [jobId]
          );
          const mergedHrIds = existingHrRes.rows.map((row) => row.hr_contact_id);
          for (const hrId of createdHrIds) {
            if (!mergedHrIds.includes(hrId)) {
              mergedHrIds.push(hrId);
            }
          }
          await client.query(
            `DELETE FROM job_application_draft_hrs WHERE draft_id = $1`,
            [jobId]
          );
          await insertDraftHrLinks(client, jobId, mergedHrIds);
        }

        if (setParts.length > 0 || input.hrContactIds !== undefined || createdHrIds.length > 0) {
          setParts.push('updated_at = NOW()');
          await client.query(
            `UPDATE job_application_drafts
             SET ${setParts.join(', ')}
             WHERE user_id = $1 AND id = $2`,
            params
          );
        }

        return queryDraftDetailById(client, userId, jobId);
      });
    } catch (error) {
      throwMappedPgError(
        error,
        'Conflict while updating draft application.',
        DRAFT_CONFLICT_MESSAGES
      );
    }
  }

  async promoteDraft(
    userId: string,
    jobId: string,
    input: PromoteDraftJobApplicationInput
  ): Promise<JobApplicationDetailDto | null> {
    if (!isUuid(userId) || !isUuid(jobId)) {
      return null;
    }
    const db = requirePool(this.pool);
    try {
      return await withTransaction(db, async (client) => {
        const currentRes = await client.query<{
          id: string;
          company_id: string;
          website_id: string | null;
          resume_id: string | null;
          job_title: string;
          job_url: string | null;
          status: ApplicationStatus;
          applied_at: string;
          salary_range: string | null;
          work_mode: string | null;
          location: string | null;
          notes: string | null;
          source: JobApplicationSource;
          external_ref: string | null;
          archived_at: Date | null;
          created_at: Date;
        }>(
          `SELECT
             id,
             company_id,
             website_id,
             resume_id,
             job_title,
             job_url,
             status,
             TO_CHAR(applied_at, 'YYYY-MM-DD') AS applied_at,
             salary_range,
             work_mode,
             location,
             notes,
             source,
             external_ref,
             archived_at,
             created_at
           FROM job_application_drafts
           WHERE id = $1 AND user_id = $2
           FOR UPDATE`,
          [jobId, userId]
        );
        const currentRow = currentRes.rows[0];
        if (!currentRow) {
          const liveCheck = await client.query<{ id: string }>(
            `SELECT id FROM job_applications WHERE id = $1 AND user_id = $2 LIMIT 1`,
            [jobId, userId]
          );
          if (liveCheck.rows.length > 0) {
            throw new DomainError('CONFLICT', 'Application is already published.');
          }
          return null;
        }
        if (currentRow.archived_at !== null) {
          throw new DomainError(
            'CONFLICT',
            'Restore the archived draft before moving it to applications.'
          );
        }

        let effectiveResumeId = currentRow.resume_id;
        if (input.resumeId !== undefined) {
          if (!isUuid(input.resumeId)) {
            throw new DomainError('VALIDATION', 'Invalid resumeId.');
          }
          const resumeCheck = await client.query<{ id: string }>(
            `SELECT id FROM resumes WHERE id = $1 AND user_id = $2 LIMIT 1`,
            [input.resumeId, userId]
          );
          if (resumeCheck.rows.length === 0) {
            throw new DomainError('NOT_FOUND', 'Selected resume not found.');
          }
          effectiveResumeId = input.resumeId;
        }

        if (!effectiveResumeId) {
          throw new DomainError(
            'VALIDATION',
            'Attach a resume before moving this draft to applications.'
          );
        }

        const effectiveStatus: ApplicationStatus = input.status ?? currentRow.status;

        await client.query(
          `INSERT INTO job_applications (
             id,
             user_id,
             company_id,
             website_id,
             resume_id,
             job_title,
             job_url,
             status,
             applied_at,
             salary_range,
             work_mode,
             location,
             notes,
             source,
             external_ref,
             promoted_at,
             created_at,
             updated_at
           )
           VALUES (
             $1,
             $2,
             $3,
             $4,
             $5,
             $6,
             $7,
             $8,
             COALESCE($9::date, $10::date),
             $11,
             $12,
             $13,
             $14,
             $15,
             $16,
             NOW(),
             $17,
             NOW()
           )`,
          [
            currentRow.id,
            userId,
            currentRow.company_id,
            currentRow.website_id,
            effectiveResumeId,
            currentRow.job_title,
            currentRow.job_url,
            effectiveStatus,
            input.appliedAt ?? null,
            currentRow.applied_at,
            currentRow.salary_range,
            currentRow.work_mode,
            currentRow.location,
            currentRow.notes,
            currentRow.source,
            currentRow.external_ref,
            currentRow.created_at
          ]
        );

        await client.query(
          `INSERT INTO job_application_hrs (job_application_id, hr_contact_id, is_primary, created_at)
           SELECT draft_id, hr_contact_id, is_primary, created_at
           FROM job_application_draft_hrs
           WHERE draft_id = $1`,
          [jobId]
        );

        await client.query(
          `INSERT INTO application_status_history (job_application_id, from_status, to_status)
           VALUES ($1, NULL, $2)`,
          [jobId, effectiveStatus]
        );

        if (currentRow.notes && currentRow.notes.trim().length > 0) {
          await client.query(
            `INSERT INTO job_application_notes (job_application_id, user_id, content)
             VALUES ($1, $2, $3)`,
            [jobId, userId, currentRow.notes.trim()]
          );
        }

        await client.query(
          `DELETE FROM job_application_drafts WHERE id = $1 AND user_id = $2`,
          [jobId, userId]
        );

        return queryJobDetailById(client, userId, jobId);
      });
    } catch (error) {
      throwMappedPgError(
        error,
        'Conflict while moving draft to applications.',
        DRAFT_CONFLICT_MESSAGES
      );
    }
  }

  async setCaution(
    userId: string,
    jobId: string,
    cautious: boolean,
    reason: string | null
  ): Promise<JobApplicationDetailDto | null> {
    if (!isUuid(userId) || !isUuid(jobId)) {
      return null;
    }
    const db = requirePool(this.pool);
    return withTransaction(db, async (client) => {
      const currentRes = await client.query<{ id: string }>(
        `SELECT id
         FROM job_applications
         WHERE id = $1 AND user_id = $2
         FOR UPDATE`,
        [jobId, userId]
      );
      const currentRow = currentRes.rows[0];
      if (!currentRow) {
        const draftCheck = await client.query<{ id: string }>(
          `SELECT id FROM job_application_drafts WHERE id = $1 AND user_id = $2 LIMIT 1`,
          [jobId, userId]
        );
        if (draftCheck.rows.length > 0) {
          throw new DomainError(
            'CONFLICT',
            'Move this draft to applications before setting a caution flag.'
          );
        }
        return null;
      }

      await client.query(
        `UPDATE job_applications
         SET
           cautioned_at = CASE
             WHEN $3::boolean THEN COALESCE(cautioned_at, NOW())
             ELSE NULL
           END,
           caution_reason = CASE
             WHEN $3::boolean THEN $4::text
             ELSE NULL
           END,
           updated_at = NOW()
         WHERE id = $1 AND user_id = $2`,
        [jobId, userId, cautious, cautious ? reason : null]
      );
      return queryJobDetailById(client, userId, jobId);
    });
  }

  async setArchived(
    userId: string,
    jobId: string,
    archived: boolean
  ): Promise<JobApplicationDetailDto | null> {
    if (!isUuid(userId) || !isUuid(jobId)) {
      return null;
    }
    const db = requirePool(this.pool);
    return withTransaction(db, async (client) => {
      const updated = await client.query<{ id: string }>(
        `UPDATE job_applications
         SET
           archived_at = CASE
             WHEN $3::boolean THEN COALESCE(archived_at, NOW())
             ELSE NULL
           END,
           updated_at = NOW()
         WHERE id = $1 AND user_id = $2
         RETURNING id`,
        [jobId, userId, archived]
      );
      if ((updated.rowCount ?? 0) > 0) {
        return queryJobDetailById(client, userId, jobId);
      }
      const updatedDraft = await client.query<{ id: string }>(
        `UPDATE job_application_drafts
         SET
           archived_at = CASE
             WHEN $3::boolean THEN COALESCE(archived_at, NOW())
             ELSE NULL
           END,
           updated_at = NOW()
         WHERE id = $1 AND user_id = $2
         RETURNING id`,
        [jobId, userId, archived]
      );
      if ((updatedDraft.rowCount ?? 0) === 0) {
        return null;
      }
      return queryDraftDetailById(client, userId, jobId);
    });
  }

  async deleteDraftById(userId: string, jobId: string): Promise<boolean> {
    if (!isUuid(userId) || !isUuid(jobId)) {
      return false;
    }
    const db = requirePool(this.pool);
    const deletedDraft = await db.query(
      `DELETE FROM job_application_drafts WHERE id = $1 AND user_id = $2`,
      [jobId, userId]
    );
    return (deletedDraft.rowCount ?? 0) > 0;
  }

  async autoRejectStale(olderThanDays: number, userId?: string): Promise<StaleRejectionResult> {
    if (!Number.isInteger(olderThanDays) || olderThanDays <= 0) {
      throw new DomainError('VALIDATION', 'olderThanDays must be a positive integer.');
    }
    if (userId !== undefined && !isUuid(userId)) {
      return { updatedCount: 0, affectedUserIds: [] };
    }
    const db = requirePool(this.pool);
    return withTransaction(db, async (client) => {
      const result = await client.query<{ id: string; user_id: string }>(
        `WITH candidates AS (
           SELECT id, user_id, status AS from_status
           FROM job_applications
           WHERE status NOT IN ('REJECTED', 'WITHDRAWN')
             AND archived_at IS NULL
             AND applied_at < (CURRENT_DATE - $1::int)
             AND ($2::uuid IS NULL OR user_id = $2::uuid)
           FOR UPDATE
         ),
         updated AS (
           UPDATE job_applications j
           SET status = 'REJECTED', updated_at = NOW()
           FROM candidates c
           WHERE j.id = c.id
             AND j.archived_at IS NULL
             AND j.status = c.from_status
             AND j.status NOT IN ('REJECTED', 'WITHDRAWN')
           RETURNING j.id, c.user_id, c.from_status
         ),
         history AS (
           INSERT INTO application_status_history (job_application_id, from_status, to_status, changed_at)
           SELECT id, from_status, 'REJECTED', NOW()
           FROM updated
         )
         SELECT id, user_id FROM updated`,
        [olderThanDays, userId ?? null]
      );
      const affectedUserIds = Array.from(new Set(result.rows.map((row) => row.user_id)));
      return {
        updatedCount: result.rows.length,
        affectedUserIds
      };
    });
  }
}
