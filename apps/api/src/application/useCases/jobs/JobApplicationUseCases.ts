import {
  isApplicationStatus,
  type ApplicationStatus,
  type CreateJobApplicationInput,
  type JobApplicationDetailDto,
  type JobApplicationListItemDto,
  type PaginatedResponseDto,
  type UpdateJobApplicationInput
} from '@jobboard/shared';
import { DomainError } from '../../../domain/errors/DomainError.js';
import type {
  JobApplicationFilters,
  JobApplicationRepository
} from '../../../domain/repositories/JobApplicationRepository.js';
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

export class ListJobApplicationsUseCase {
  constructor(private readonly jobs: JobApplicationRepository) {}

  async execute(
    userId: string,
    rawFilters?: {
      status?: string | undefined;
      companyId?: string | undefined;
      query?: string | undefined;
      sort?: string | undefined;
      archived?: string | undefined;
      page?: string | undefined;
      limit?: string | undefined;
    }
  ): Promise<JobApplicationListItemDto[] | PaginatedResponseDto<JobApplicationListItemDto>> {
    const filters: JobApplicationFilters = {};

    const archived = normalizeOptionalText(rawFilters?.archived);
    if (archived) {
      if (archived !== 'true' && archived !== 'false') {
        throw new DomainError('VALIDATION', 'archived must be true or false.');
      }
      filters.archived = archived === 'true';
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
    if (pagination) {
      return this.jobs.listPageByUser(userId, filters, pagination);
    }

    return this.jobs.listByUser(userId, filters);
  }
}

export class GetJobApplicationDetailUseCase {
  constructor(private readonly jobs: JobApplicationRepository) {}

  async execute(userId: string, jobId: string): Promise<JobApplicationDetailDto> {
    const detail = await this.jobs.findDetailById(userId, jobId);
    if (!detail) {
      throw new DomainError('NOT_FOUND', 'Job application not found.');
    }
    return detail;
  }
}

export class CreateJobApplicationUseCase {
  constructor(
    private readonly jobs: JobApplicationRepository,
    private readonly createResume: CreateResumeUseCase
  ) {}

  async execute(
    userId: string,
    sessionId: string,
    input: CreateJobApplicationInput
  ): Promise<JobApplicationDetailDto> {
    const jobTitle = normalizeRequiredText(input.jobTitle, 'jobTitle');
    const jobUrl = normalizeOptionalUrl(input.jobUrl, 'jobUrl');

    let status: ApplicationStatus = 'APPLIED';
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
      const newResumeDriveFileId = normalizeOptionalText(input.newResume.driveFileId);
      if (newResumeDriveFileId && !normalizeOptionalText(input.newResume.driveUrl)) {
        const createdResume = await this.createResume.execute(
          userId,
          sessionId,
          input.newResume
        );
        sanitizedInput.resumeId = createdResume.id;
      } else {
        const resumeTitle = normalizeRequiredText(input.newResume.title, 'newResume.title');
        const resumeDriveUrl = normalizeRequiredHttpUrl(
          input.newResume.driveUrl,
          'newResume.driveUrl'
        );
        sanitizedInput.newResume = {
          title: resumeTitle,
          fileName: normalizeOptionalText(input.newResume.fileName) ?? resumeTitle,
          mimeType: normalizeOptionalText(input.newResume.mimeType) ?? 'application/pdf',
          fileSizeBytes:
            typeof input.newResume.fileSizeBytes === 'number' &&
            Number.isInteger(input.newResume.fileSizeBytes) &&
            input.newResume.fileSizeBytes >= 0
              ? input.newResume.fileSizeBytes
              : 0,
          driveUrl: resumeDriveUrl
        };
        if (newResumeDriveFileId) {
          sanitizedInput.newResume.driveFileId = newResumeDriveFileId;
        }
      }
    }

    return this.jobs.createAtomic(userId, sanitizedInput);
  }
}

export class UpdateJobStatusUseCase {
  constructor(private readonly jobs: JobApplicationRepository) {}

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
    return updated;
  }
}

export class UpdateJobApplicationUseCase {
  constructor(private readonly jobs: JobApplicationRepository) {}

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
    return updated;
  }
}

export class AddJobApplicationNoteUseCase {
  constructor(private readonly jobs: JobApplicationRepository) {}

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
    return updated;
  }
}

export class SetJobArchiveUseCase {
  constructor(private readonly jobs: JobApplicationRepository) {}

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
    return updated;
  }
}
