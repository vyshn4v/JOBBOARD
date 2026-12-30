import {
  isApplicationStatus,
  type ApplicationStatus,
  type CautiousApplicationMatchDto,
  type CreateJobApplicationInput,
  type CreateResumeInput,
  type JobApplicationDetailDto,
  type JobApplicationListItemDto,
  type JobApplicationSource,
  type PaginatedResponseDto,
  type PromoteDraftJobApplicationInput,
  type UpdateDraftJobApplicationInput,
  type UpdateJobApplicationInput
} from '@jobboard/shared';
import { DomainError } from '../../../domain/errors/DomainError.js';
import type {
  CautionLookupParams,
  JobApplicationFilters,
  JobApplicationRepository,
  StaleRejectionResult
} from '../../../domain/repositories/JobApplicationRepository.js';
import type { CachePort } from '../../../domain/services/CachePort.js';
import {
  CACHE_TTLS,
  cacheKeys,
  cacheScopes,
  getOrSetCache,
  invalidateCacheScopes
} from '../../cache/cacheKeys.js';
import {
  normalizeIdList,
  normalizeOptionalIsoDate,
  normalizeOptionalText,
  normalizeOptionalUrl,
  normalizeRequiredHttpUrl,
  normalizeRequiredText,
  parseOptionalPagination
} from '../../validation/inputValidators.js';
import { normalizeCreateCompanyInput } from '../companies/CompanyUseCases.js';
import { normalizeCreateHrInput } from '../hrs/HrUseCases.js';
import type { CreateResumeUseCase } from '../resumes/ResumeUseCases.js';

function jobMutationScopes(userId: string): string[] {
  return [
    cacheScopes.jobs(userId),
    cacheScopes.companies(userId),
    cacheScopes.hrs(userId),
    cacheScopes.resumes(userId)
  ];
}

function normalizeExternalRef(value: unknown): string | null {
  const ref = normalizeOptionalText(value);
  if (ref && ref.length > 200) {
    throw new DomainError('VALIDATION', 'externalRef must be 200 characters or fewer.');
  }
  return ref;
}

async function resolveInlineResumeInput(
  rawResume: CreateResumeInput,
  userId: string,
  sessionId: string,
  createResume: CreateResumeUseCase,
  allowDriveVerification: boolean
): Promise<{ resumeId?: string; newResume?: CreateResumeInput }> {
  const driveFileId = normalizeOptionalText(rawResume.driveFileId);
  if (driveFileId && !normalizeOptionalText(rawResume.driveUrl)) {
    if (!allowDriveVerification) {
      throw new DomainError(
        'VALIDATION',
        'Provide resumeId or newResume.driveUrl when authenticating with an API key.'
      );
    }
    const createdResume = await createResume.execute(userId, sessionId, rawResume);
    return { resumeId: createdResume.id };
  }

  const resumeTitle = normalizeRequiredText(rawResume.title, 'newResume.title');
  const resumeDriveUrl = normalizeRequiredHttpUrl(rawResume.driveUrl, 'newResume.driveUrl');
  const sanitizedResume: CreateResumeInput = {
    title: resumeTitle,
    fileName: normalizeOptionalText(rawResume.fileName) ?? resumeTitle,
    mimeType: normalizeOptionalText(rawResume.mimeType) ?? 'application/pdf',
    fileSizeBytes:
      typeof rawResume.fileSizeBytes === 'number' &&
      Number.isInteger(rawResume.fileSizeBytes) &&
      rawResume.fileSizeBytes >= 0
        ? rawResume.fileSizeBytes
        : 0,
    driveUrl: resumeDriveUrl
  };
  if (driveFileId) {
    sanitizedResume.driveFileId = driveFileId;
  }
  return { newResume: sanitizedResume };
}

export interface CreateJobExecutionOptions {
  forceDraft?: boolean;
  source?: JobApplicationSource;
  allowDriveVerification?: boolean;
}

export interface UpdateDraftExecutionOptions {
  allowDriveVerification?: boolean;
}

export const STALE_APPLICATION_DAYS = 60;

export class AutoRejectStaleApplicationsUseCase {
  constructor(
    private readonly jobs: JobApplicationRepository,
    private readonly cache?: CachePort,
    private readonly olderThanDays: number = STALE_APPLICATION_DAYS
  ) {}

  async execute(userId?: string): Promise<StaleRejectionResult> {
    if (!Number.isInteger(this.olderThanDays) || this.olderThanDays <= 0) {
      throw new DomainError('VALIDATION', 'olderThanDays must be a positive integer.');
    }
    const result = await this.jobs.autoRejectStale(this.olderThanDays, userId);
    if (result.updatedCount > 0 && result.affectedUserIds.length > 0) {
      const scopes = result.affectedUserIds.flatMap((affectedUserId) =>
        jobMutationScopes(affectedUserId)
      );
      await invalidateCacheScopes(this.cache, scopes);
    }
    return result;
  }
}

export class ListJobApplicationsUseCase {
  constructor(
    private readonly jobs: JobApplicationRepository,
    private readonly cache?: CachePort
  ) {}

  async execute(
    userId: string,
    rawFilters?: {
      status?: string | undefined;
      companyId?: string | undefined;
      query?: string | undefined;
      sort?: string | undefined;
      archived?: string | undefined;
      cautious?: string | undefined;
      draft?: string | undefined;
      page?: string | undefined;
      limit?: string | undefined;
    }
  ): Promise<JobApplicationListItemDto[] | PaginatedResponseDto<JobApplicationListItemDto>> {
    const filters: JobApplicationFilters = {};

    const draft = normalizeOptionalText(rawFilters?.draft);
    if (draft) {
      if (draft !== 'true' && draft !== 'false') {
        throw new DomainError('VALIDATION', 'draft must be true or false.');
      }
      filters.draft = draft === 'true';
    }

    const archived = normalizeOptionalText(rawFilters?.archived);
    if (archived) {
      if (archived !== 'true' && archived !== 'false') {
        throw new DomainError('VALIDATION', 'archived must be true or false.');
      }
      filters.archived = archived === 'true';
    }

    const cautious = normalizeOptionalText(rawFilters?.cautious);
    if (cautious) {
      if (cautious !== 'true' && cautious !== 'false') {
        throw new DomainError('VALIDATION', 'cautious must be true or false.');
      }
      filters.cautious = cautious === 'true';
    }

    const status = normalizeOptionalText(rawFilters?.status);
    if (status) {
      if (!isApplicationStatus(status)) {
        throw new DomainError('VALIDATION', `Unsupported application status: ${status}`);
      }
      filters.status = status;
    }

    const companyId = normalizeOptionalText(rawFilters?.companyId);
    if (companyId) {
      filters.companyId = companyId;
    }

    const query = normalizeOptionalText(rawFilters?.query);
    if (query) {
      filters.query = query;
    }

    const sort = normalizeOptionalText(rawFilters?.sort);
    if (sort) {
      if (sort !== 'recent' && sort !== 'company' && sort !== 'status') {
        throw new DomainError('VALIDATION', 'sort must be one of: recent, company, status.');
      }
      filters.sort = sort;
    }

    const pagination = parseOptionalPagination(rawFilters?.page, rawFilters?.limit);
    const cacheKey = cacheKeys.jobsList(userId, {
      draft: filters.draft ?? false,
      archived: filters.archived ?? false,
      cautious: filters.cautious,
      status: filters.status,
      companyId: filters.companyId,
      query: filters.query?.toLowerCase(),
      sort: filters.sort,
      page: pagination?.page,
      limit: pagination?.limit
    });
    const cacheOptions = {
      ttlSeconds: CACHE_TTLS.workspace,
      scopes: [cacheScopes.jobs(userId)]
    };
    if (pagination) {
      return getOrSetCache(this.cache, cacheKey, cacheOptions, () =>
        this.jobs.listPageByUser(userId, filters, pagination)
      );
    }

    return getOrSetCache(this.cache, cacheKey, cacheOptions, () =>
      this.jobs.listByUser(userId, filters)
    );
  }
}

export class GetJobApplicationDetailUseCase {
  constructor(
    private readonly jobs: JobApplicationRepository,
    private readonly cache?: CachePort
  ) {}

  async execute(userId: string, jobId: string): Promise<JobApplicationDetailDto> {
    return getOrSetCache(
      this.cache,
      cacheKeys.jobDetail(userId, jobId),
      {
        ttlSeconds: CACHE_TTLS.workspace,
        scopes: [cacheScopes.jobs(userId)]
      },
      async () => {
        const detail = await this.jobs.findDetailById(userId, jobId);
        if (!detail) {
          throw new DomainError('NOT_FOUND', 'Job application not found.');
        }
        return detail;
      }
    );
  }
}

export class CreateJobApplicationUseCase {
  constructor(
    private readonly jobs: JobApplicationRepository,
    private readonly createResume: CreateResumeUseCase,
    private readonly cache?: CachePort
  ) {}

  async execute(
    userId: string,
    sessionId: string,
    input: CreateJobApplicationInput,
    options?: CreateJobExecutionOptions
  ): Promise<JobApplicationDetailDto> {
    if (options?.forceDraft !== true && input.isDraft !== undefined && typeof input.isDraft !== 'boolean') {
      throw new DomainError('VALIDATION', 'isDraft must be a boolean.');
    }
    const isDraft = options?.forceDraft === true ? true : input.isDraft === true;
    const source: JobApplicationSource = options?.source ?? 'web';
    const allowDriveVerification = options?.allowDriveVerification ?? true;
    const externalRef = normalizeExternalRef(input.externalRef);

    const jobTitle = normalizeRequiredText(input.jobTitle, 'jobTitle');
    const jobUrl = normalizeOptionalUrl(input.jobUrl, 'jobUrl');

    let status: ApplicationStatus = isDraft ? 'SAVED' : 'APPLIED';
    if (input.status !== undefined) {
      if (typeof input.status !== 'string' || !isApplicationStatus(input.status)) {
        throw new DomainError('VALIDATION', 'Invalid application status.');
      }
      status = input.status;
    }

    const appliedAt = normalizeOptionalIsoDate(input.appliedAt, 'appliedAt');
    const companyId = normalizeOptionalText(input.companyId);
    const hasNewCompany = input.newCompany !== undefined;

    if ((!companyId && !hasNewCompany) || (companyId && hasNewCompany)) {
      throw new DomainError(
        'VALIDATION',
        'Provide either an existing companyId or newCompany details.'
      );
    }

    const sanitizedInput: CreateJobApplicationInput = {
      jobTitle,
      jobUrl,
      status,
      salaryRange: normalizeOptionalText(input.salaryRange),
      workMode: normalizeOptionalText(input.workMode),
      location: normalizeOptionalText(input.location),
      notes: normalizeOptionalText(input.notes),
      externalRef,
      websiteId: normalizeOptionalText(input.websiteId),
      newWebsiteUrl: normalizeOptionalUrl(input.newWebsiteUrl, 'newWebsiteUrl'),
      hrContactIds: normalizeIdList(input.hrContactIds, 'hrContactIds'),
      resumeId: normalizeOptionalText(input.resumeId)
    };

    if (appliedAt !== undefined) {
      sanitizedInput.appliedAt = appliedAt;
    }

    if (companyId) {
      sanitizedInput.companyId = companyId;
    } else if (input.newCompany) {
      sanitizedInput.newCompany = normalizeCreateCompanyInput(input.newCompany);
    }

    if (input.newHrContacts !== undefined) {
      if (!Array.isArray(input.newHrContacts)) {
        throw new DomainError('VALIDATION', 'newHrContacts must be an array.');
      }
      sanitizedInput.newHrContacts = input.newHrContacts.map((hr) =>
        normalizeCreateHrInput({ ...hr, companyId: null })
      );
    }

    if (input.newResume !== undefined) {
      if (sanitizedInput.resumeId) {
        throw new DomainError('VALIDATION', 'Provide either resumeId or newResume, not both.');
      }
      const resolved = await resolveInlineResumeInput(
        input.newResume,
        userId,
        sessionId,
        this.createResume,
        allowDriveVerification
      );
      if (resolved.resumeId) {
        sanitizedInput.resumeId = resolved.resumeId;
      } else if (resolved.newResume) {
        sanitizedInput.newResume = resolved.newResume;
      }
    }

    const created = await this.jobs.createAtomic(userId, sanitizedInput, {
      isDraft,
      source,
      externalRef
    });
    await invalidateCacheScopes(this.cache, jobMutationScopes(userId));
    return created;
  }
}

export class UpdateDraftJobApplicationUseCase {
  constructor(
    private readonly jobs: JobApplicationRepository,
    private readonly createResume: CreateResumeUseCase,
    private readonly cache?: CachePort
  ) {}

  async execute(
    userId: string,
    sessionId: string,
    jobId: string,
    input: UpdateDraftJobApplicationInput,
    options?: UpdateDraftExecutionOptions
  ): Promise<JobApplicationDetailDto> {
    const allowDriveVerification = options?.allowDriveVerification ?? true;
    if (input.companyId !== undefined && input.newCompany !== undefined) {
      throw new DomainError(
        'VALIDATION',
        'Provide either an existing companyId or newCompany details, not both.'
      );
    }
    if (input.resumeId !== undefined && input.newResume !== undefined) {
      throw new DomainError('VALIDATION', 'Provide either resumeId or newResume, not both.');
    }

    const sanitized: UpdateDraftJobApplicationInput = {};

    if (input.jobTitle !== undefined) {
      sanitized.jobTitle = normalizeRequiredText(input.jobTitle, 'jobTitle');
    }
    if (input.jobUrl !== undefined) {
      sanitized.jobUrl = normalizeOptionalUrl(input.jobUrl, 'jobUrl');
    }
    if (input.status !== undefined) {
      if (typeof input.status !== 'string' || !isApplicationStatus(input.status)) {
        throw new DomainError('VALIDATION', 'Invalid application status.');
      }
      sanitized.status = input.status;
    }
    if (input.appliedAt !== undefined) {
      const parsedDate = normalizeOptionalIsoDate(input.appliedAt, 'appliedAt');
      if (parsedDate) {
        sanitized.appliedAt = parsedDate;
      }
    }
    if (input.salaryRange !== undefined) {
      sanitized.salaryRange = normalizeOptionalText(input.salaryRange);
    }
    if (input.workMode !== undefined) {
      sanitized.workMode = normalizeOptionalText(input.workMode);
    }
    if (input.location !== undefined) {
      sanitized.location = normalizeOptionalText(input.location);
    }
    if (input.notes !== undefined) {
      sanitized.notes = normalizeOptionalText(input.notes);
    }
    if (input.externalRef !== undefined) {
      sanitized.externalRef = normalizeExternalRef(input.externalRef);
    }
    if (input.companyId !== undefined) {
      const normalizedCompanyId = normalizeOptionalText(input.companyId);
      if (!normalizedCompanyId) {
        throw new DomainError('VALIDATION', 'companyId must be a non-empty string.');
      }
      sanitized.companyId = normalizedCompanyId;
    }
    if (input.newCompany !== undefined) {
      sanitized.newCompany = normalizeCreateCompanyInput(input.newCompany);
    }
    if (input.websiteId !== undefined) {
      sanitized.websiteId = normalizeOptionalText(input.websiteId);
    }
    if (input.newWebsiteUrl !== undefined) {
      sanitized.newWebsiteUrl = normalizeOptionalUrl(input.newWebsiteUrl, 'newWebsiteUrl');
    }
    if (input.hrContactIds !== undefined) {
      sanitized.hrContactIds = normalizeIdList(input.hrContactIds, 'hrContactIds');
    }
    if (input.newHrContacts !== undefined) {
      if (!Array.isArray(input.newHrContacts)) {
        throw new DomainError('VALIDATION', 'newHrContacts must be an array.');
      }
      sanitized.newHrContacts = input.newHrContacts.map((hr) =>
        normalizeCreateHrInput({ ...hr, companyId: null })
      );
    }
    if (input.resumeId !== undefined) {
      sanitized.resumeId = normalizeOptionalText(input.resumeId);
    }
    if (input.newResume !== undefined) {
      const resolved = await resolveInlineResumeInput(
        input.newResume,
        userId,
        sessionId,
        this.createResume,
        allowDriveVerification
      );
      if (resolved.resumeId) {
        sanitized.resumeId = resolved.resumeId;
      } else if (resolved.newResume) {
        sanitized.newResume = resolved.newResume;
      }
    }

    const updated = await this.jobs.updateDraft(userId, jobId, sanitized);
    if (!updated) {
      throw new DomainError('NOT_FOUND', 'Draft application not found.');
    }
    await invalidateCacheScopes(this.cache, jobMutationScopes(userId));
    return updated;
  }
}

export class PromoteDraftJobApplicationUseCase {
  constructor(
    private readonly jobs: JobApplicationRepository,
    private readonly cache?: CachePort
  ) {}

  async execute(
    userId: string,
    jobId: string,
    input: PromoteDraftJobApplicationInput = {}
  ): Promise<JobApplicationDetailDto> {
    const sanitized: PromoteDraftJobApplicationInput = {};

    if (input.status !== undefined) {
      if (typeof input.status !== 'string' || !isApplicationStatus(input.status)) {
        throw new DomainError('VALIDATION', 'Invalid application status.');
      }
      sanitized.status = input.status;
    }
    if (input.appliedAt !== undefined) {
      const parsedDate = normalizeOptionalIsoDate(input.appliedAt, 'appliedAt');
      if (parsedDate) {
        sanitized.appliedAt = parsedDate;
      }
    }
    if (input.resumeId !== undefined) {
      const resumeId = normalizeOptionalText(input.resumeId);
      if (!resumeId) {
        throw new DomainError('VALIDATION', 'resumeId must be a non-empty string.');
      }
      sanitized.resumeId = resumeId;
    }

    const promoted = await this.jobs.promoteDraft(userId, jobId, sanitized);
    if (!promoted) {
      throw new DomainError('NOT_FOUND', 'Draft application not found.');
    }
    await invalidateCacheScopes(this.cache, jobMutationScopes(userId));
    return promoted;
  }
}

export class UpdateJobStatusUseCase {
  constructor(
    private readonly jobs: JobApplicationRepository,
    private readonly cache?: CachePort
  ) {}

  async execute(
    userId: string,
    jobId: string,
    rawStatus: unknown
  ): Promise<JobApplicationDetailDto> {
    if (typeof rawStatus !== 'string' || !isApplicationStatus(rawStatus)) {
      throw new DomainError('VALIDATION', 'Invalid application status.');
    }
    const updated = await this.jobs.updateStatus(userId, jobId, rawStatus);
    if (!updated) {
      throw new DomainError('NOT_FOUND', 'Job application not found.');
    }
    await invalidateCacheScopes(this.cache, jobMutationScopes(userId));
    return updated;
  }
}

export class UpdateJobApplicationUseCase {
  constructor(
    private readonly jobs: JobApplicationRepository,
    private readonly cache?: CachePort
  ) {}

  async execute(
    userId: string,
    jobId: string,
    input: UpdateJobApplicationInput
  ): Promise<JobApplicationDetailDto> {
    const sanitized: UpdateJobApplicationInput = {};

    if (input.jobTitle !== undefined) {
      sanitized.jobTitle = normalizeRequiredText(input.jobTitle, 'jobTitle');
    }
    if (input.jobUrl !== undefined) {
      sanitized.jobUrl = normalizeOptionalUrl(input.jobUrl, 'jobUrl');
    }
    if (input.appliedAt !== undefined) {
      const parsedDate = normalizeOptionalIsoDate(input.appliedAt, 'appliedAt');
      if (parsedDate) {
        sanitized.appliedAt = parsedDate;
      }
    }
    if (input.salaryRange !== undefined) {
      sanitized.salaryRange = normalizeOptionalText(input.salaryRange);
    }
    if (input.workMode !== undefined) {
      sanitized.workMode = normalizeOptionalText(input.workMode);
    }
    if (input.location !== undefined) {
      sanitized.location = normalizeOptionalText(input.location);
    }
    if (input.notes !== undefined) {
      sanitized.notes = normalizeOptionalText(input.notes);
    }
    if (input.websiteId !== undefined) {
      sanitized.websiteId = normalizeOptionalText(input.websiteId);
    }
    if (input.resumeId !== undefined) {
      sanitized.resumeId = normalizeOptionalText(input.resumeId);
    }
    if (input.hrContactIds !== undefined) {
      sanitized.hrContactIds = normalizeIdList(input.hrContactIds, 'hrContactIds');
    }

    const updated = await this.jobs.update(userId, jobId, sanitized);
    if (!updated) {
      throw new DomainError('NOT_FOUND', 'Job application not found.');
    }
    await invalidateCacheScopes(this.cache, jobMutationScopes(userId));
    return updated;
  }
}

export class AddJobApplicationNoteUseCase {
  constructor(
    private readonly jobs: JobApplicationRepository,
    private readonly cache?: CachePort
  ) {}

  async execute(
    userId: string,
    jobId: string,
    rawContent: unknown
  ): Promise<JobApplicationDetailDto> {
    const content = normalizeRequiredText(rawContent, 'content');
    if (content.length > 5000) {
      throw new DomainError('VALIDATION', 'Note must be 5000 characters or fewer.');
    }
    const updated = await this.jobs.addNote(userId, jobId, content);
    if (!updated) {
      throw new DomainError('NOT_FOUND', 'Job application not found.');
    }
    await invalidateCacheScopes(this.cache, [cacheScopes.jobs(userId)]);
    return updated;
  }
}

export class FindCautiousMatchesUseCase {
  constructor(
    private readonly jobs: JobApplicationRepository,
    private readonly cache?: CachePort
  ) {}

  async execute(
    userId: string,
    rawParams?: {
      companyId?: string | undefined;
      companyName?: string | undefined;
      hrIds?: string | undefined;
    }
  ): Promise<CautiousApplicationMatchDto[]> {
    const params: CautionLookupParams = {};

    const companyId = normalizeOptionalText(rawParams?.companyId);
    if (companyId) {
      params.companyId = companyId;
    }

    const companyName = normalizeOptionalText(rawParams?.companyName);
    if (companyName) {
      params.companyName = companyName;
    }

    const rawHrIds = normalizeOptionalText(rawParams?.hrIds);
    if (rawHrIds) {
      const hrIds = Array.from(
        new Set(
          rawHrIds
            .split(',')
            .map((id) => id.trim())
            .filter((id) => id.length > 0)
        )
      );
      if (hrIds.length > 0) {
        params.hrIds = hrIds;
      }
    }

    if (!params.companyId && !params.companyName && !params.hrIds) {
      return [];
    }

    const cacheKey = cacheKeys.jobCautions(userId, {
      companyId: params.companyId,
      companyName: params.companyName?.toLowerCase(),
      hrIds: params.hrIds ? [...params.hrIds].sort().join(',') : undefined
    });
    return getOrSetCache(
      this.cache,
      cacheKey,
      {
        ttlSeconds: CACHE_TTLS.workspace,
        scopes: [cacheScopes.jobs(userId)]
      },
      () => this.jobs.findCautiousMatches(userId, params)
    );
  }
}

export class SetJobCautionUseCase {
  constructor(
    private readonly jobs: JobApplicationRepository,
    private readonly cache?: CachePort
  ) {}

  async execute(
    userId: string,
    jobId: string,
    rawCautious: unknown,
    rawReason?: unknown
  ): Promise<JobApplicationDetailDto> {
    if (typeof rawCautious !== 'boolean') {
      throw new DomainError('VALIDATION', 'cautious must be a boolean.');
    }

    const reason = rawCautious ? normalizeOptionalText(rawReason) : null;
    if (reason && reason.length > 1000) {
      throw new DomainError('VALIDATION', 'Caution reason must be 1000 characters or fewer.');
    }

    const updated = await this.jobs.setCaution(userId, jobId, rawCautious, reason);
    if (!updated) {
      throw new DomainError('NOT_FOUND', 'Job application not found.');
    }
    await invalidateCacheScopes(this.cache, jobMutationScopes(userId));
    return updated;
  }
}

export class SetJobArchiveUseCase {
  constructor(
    private readonly jobs: JobApplicationRepository,
    private readonly cache?: CachePort
  ) {}

  async execute(
    userId: string,
    jobId: string,
    rawArchived: unknown
  ): Promise<JobApplicationDetailDto> {
    if (typeof rawArchived !== 'boolean') {
      throw new DomainError('VALIDATION', 'archived must be a boolean.');
    }
    const updated = await this.jobs.setArchived(userId, jobId, rawArchived);
    if (!updated) {
      throw new DomainError('NOT_FOUND', 'Job application not found.');
    }
    await invalidateCacheScopes(this.cache, jobMutationScopes(userId));
    return updated;
  }
}

export class DeleteDraftJobApplicationUseCase {
  constructor(
    private readonly jobs: JobApplicationRepository,
    private readonly cache?: CachePort
  ) {}

  async execute(userId: string, jobId: string): Promise<void> {
    const deleted = await this.jobs.deleteDraftById(userId, jobId);
    if (!deleted) {
      throw new DomainError('NOT_FOUND', 'Draft application not found.');
    }
    await invalidateCacheScopes(this.cache, jobMutationScopes(userId));
  }
}
