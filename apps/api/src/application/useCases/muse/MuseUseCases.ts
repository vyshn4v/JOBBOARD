import {
  APPLICATION_STATUSES,
  WEBSITE_LABELS,
  WORK_MODES,
  type JobApplicationDetailDto,
  type MuseLookupResultDto,
  type MuseLookupSchemaHintsDto
} from '@jobboard/shared';
import { DomainError } from '../../../domain/errors/DomainError.js';
import type { JobApplicationRepository } from '../../../domain/repositories/JobApplicationRepository.js';
import type {
  MuseLookupFilters,
  MuseLookupRepository
} from '../../../domain/repositories/MuseLookupRepository.js';
import { normalizeOptionalText, normalizeOptionalUrl } from '../../validation/inputValidators.js';

const DEFAULT_LOOKUP_LIMIT = 20;
const MAX_LOOKUP_LIMIT = 50;
const POSITIVE_INT_PATTERN = /^\d+$/;

export const MUSE_SCHEMA_HINTS: MuseLookupSchemaHintsDto = {
  statuses: APPLICATION_STATUSES,
  workModes: WORK_MODES,
  websiteLabels: WEBSITE_LABELS,
  defaultDraftStatus: 'SAVED',
  companyRule: 'Provide either companyId or newCompany, never both.',
  locationFormat: 'City, State, Country (or Remote)',
  companyLocationMeaning: 'Company headquarters (HQ) location, not the job posting location.',
  jobLocationMeaning: 'Location listed in the job posting (or Remote).',
  locationEndpoints: {
    match: '/api/muse/locations/match',
    countries: '/api/muse/locations/countries',
    states: '/api/muse/locations/countries/:countryIso2/states',
    cities: '/api/muse/locations/countries/:countryIso2/states/:stateIso2/cities'
  }
};

function parseLookupLimit(rawLimit: string | undefined): number {
  const trimmed = normalizeOptionalText(rawLimit);
  if (!trimmed) {
    return DEFAULT_LOOKUP_LIMIT;
  }
  if (!POSITIVE_INT_PATTERN.test(trimmed)) {
    throw new DomainError('VALIDATION', `limit must be between 1 and ${MAX_LOOKUP_LIMIT}.`);
  }
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > MAX_LOOKUP_LIMIT) {
    throw new DomainError('VALIDATION', `limit must be between 1 and ${MAX_LOOKUP_LIMIT}.`);
  }
  return parsed;
}

function extractNormalizedWebsiteHost(rawWebsite: string | undefined): string | undefined {
  const trimmed = normalizeOptionalText(rawWebsite);
  if (!trimmed) {
    return undefined;
  }
  const candidate = trimmed.includes('://') ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new DomainError('VALIDATION', 'websiteUrl must use http or https.');
    }
    const host = parsed.hostname.trim().toLowerCase().replace(/^www\./, '');
    if (!host || !host.includes('.')) {
      throw new DomainError('VALIDATION', 'websiteUrl must contain a valid hostname.');
    }
    return host;
  } catch (error) {
    if (error instanceof DomainError) {
      throw error;
    }
    throw new DomainError('VALIDATION', 'websiteUrl must be a valid URL or hostname.');
  }
}

export class MuseLookupUseCase {
  constructor(private readonly lookupRepo: MuseLookupRepository) {}

  async execute(
    userId: string,
    rawQuery?: {
      q?: string | undefined;
      companyName?: string | undefined;
      websiteUrl?: string | undefined;
      hrName?: string | undefined;
      hrEmail?: string | undefined;
      hrPhone?: string | undefined;
      jobTitle?: string | undefined;
      jobUrl?: string | undefined;
      externalRef?: string | undefined;
      limit?: string | undefined;
    }
  ): Promise<MuseLookupResultDto> {
    const filters: MuseLookupFilters = {
      limit: parseLookupLimit(rawQuery?.limit)
    };

    const query = normalizeOptionalText(rawQuery?.q);
    if (query) {
      filters.query = query;
    }
    const companyName = normalizeOptionalText(rawQuery?.companyName);
    if (companyName) {
      filters.companyName = companyName;
    }
    const websiteHost = extractNormalizedWebsiteHost(rawQuery?.websiteUrl);
    if (websiteHost) {
      filters.websiteHost = websiteHost;
    }
    const hrName = normalizeOptionalText(rawQuery?.hrName);
    if (hrName) {
      filters.hrName = hrName;
    }
    const hrEmail = normalizeOptionalText(rawQuery?.hrEmail);
    if (hrEmail) {
      filters.hrEmail = hrEmail;
    }
    const hrPhone = normalizeOptionalText(rawQuery?.hrPhone);
    if (hrPhone) {
      filters.hrPhone = hrPhone;
    }
    const jobTitle = normalizeOptionalText(rawQuery?.jobTitle);
    if (jobTitle) {
      filters.jobTitle = jobTitle;
    }
    const jobUrl = normalizeOptionalUrl(rawQuery?.jobUrl, 'jobUrl');
    if (jobUrl) {
      filters.jobUrl = jobUrl;
    }
    const externalRef = normalizeOptionalText(rawQuery?.externalRef);
    if (externalRef) {
      if (externalRef.length > 200) {
        throw new DomainError('VALIDATION', 'externalRef must be 200 characters or fewer.');
      }
      filters.externalRef = externalRef;
    }

    const result = await this.lookupRepo.lookup(userId, filters);
    return {
      ...result,
      schemaHints: MUSE_SCHEMA_HINTS
    };
  }
}

export class GetMuseDraftDetailUseCase {
  constructor(private readonly jobs: JobApplicationRepository) {}

  async execute(userId: string, draftId: string): Promise<JobApplicationDetailDto> {
    const detail = await this.jobs.findDetailById(userId, draftId);
    if (!detail || detail.isDraft !== true) {
      throw new DomainError('NOT_FOUND', 'Draft application not found.');
    }
    return detail;
  }
}
