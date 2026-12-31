import {
  WEBSITE_LABELS,
  type CompanyDto,
  type CreateCompanyInput,
  type PaginatedResponseDto,
  type UpdateCompanyInput
} from '@jobboard/shared';
import { DomainError } from '../../../domain/errors/DomainError.js';
import type { CompanyRepository, CompanySortOption } from '../../../domain/repositories/CompanyRepository.js';
import type { CachePort } from '../../../domain/services/CachePort.js';
import {
  CACHE_TTLS,
  cacheKeys,
  cacheScopes,
  getOrSetCache,
  invalidateCacheScopes
} from '../../cache/cacheKeys.js';
import {
  normalizeOptionalText,
  normalizeOptionalUrl,
  normalizeRequiredText,
  parseOptionalPagination
} from '../../validation/inputValidators.js';

export function normalizeWebsiteLabel(label: unknown): string {
  const normalized = normalizeOptionalText(label) ?? 'main';
  if (!(WEBSITE_LABELS as readonly string[]).includes(normalized)) {
    throw new DomainError(
      'VALIDATION',
      `websiteLabel must be one of: ${WEBSITE_LABELS.join(', ')}.`
    );
  }
  return normalized;
}

export function normalizeCreateCompanyInput(input: CreateCompanyInput): CreateCompanyInput {
  const name = normalizeRequiredText(input.name, 'name');
  const websiteUrl = normalizeOptionalUrl(input.websiteUrl, 'websiteUrl');

  return {
    name,
    industry: normalizeOptionalText(input.industry),
    location: normalizeOptionalText(input.location),
    notes: normalizeOptionalText(input.notes),
    websiteUrl,
    websiteLabel: websiteUrl ? normalizeWebsiteLabel(input.websiteLabel) : 'main'
  };
}

const COMPANY_SORT_OPTIONS: readonly CompanySortOption[] = ['name', 'recent', 'apps', 'cautious'];

export class ListCompaniesUseCase {
  constructor(
    private readonly companies: CompanyRepository,
    private readonly cache?: CachePort
  ) {}

  async execute(
    userId: string,
    rawFilters?: {
      query?: string | undefined;
      archived?: string | undefined;
      cautious?: string | undefined;
      hasApplications?: string | undefined;
      sort?: string | undefined;
      page?: string | undefined;
      limit?: string | undefined;
    }
  ): Promise<CompanyDto[] | PaginatedResponseDto<CompanyDto>> {
    const filters: {
      query?: string;
      archived?: boolean;
      cautious?: boolean;
      hasApplications?: boolean;
      sort?: CompanySortOption;
    } = {};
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
    const hasApplications = normalizeOptionalText(rawFilters?.hasApplications);
    if (hasApplications) {
      if (hasApplications !== 'true' && hasApplications !== 'false') {
        throw new DomainError('VALIDATION', 'hasApplications must be true or false.');
      }
      filters.hasApplications = hasApplications === 'true';
    }
    const sort = normalizeOptionalText(rawFilters?.sort);
    if (sort) {
      if (!(COMPANY_SORT_OPTIONS as readonly string[]).includes(sort)) {
        throw new DomainError('VALIDATION', 'sort must be one of: name, recent, apps, cautious.');
      }
      filters.sort = sort as CompanySortOption;
    }
    const normalizedQuery = normalizeOptionalText(rawFilters?.query);
    if (normalizedQuery) {
      filters.query = normalizedQuery;
    }
    const pagination = parseOptionalPagination(rawFilters?.page, rawFilters?.limit);
    const cacheKey = cacheKeys.companiesList(userId, {
      archived: filters.archived ?? false,
      cautious: filters.cautious,
      hasApplications: filters.hasApplications,
      sort: filters.sort,
      query: filters.query?.toLowerCase(),
      page: pagination?.page,
      limit: pagination?.limit
    });
    const cacheOptions = {
      ttlSeconds: CACHE_TTLS.workspace,
      scopes: [cacheScopes.companies(userId)]
    };
    if (pagination) {
      return getOrSetCache(this.cache, cacheKey, cacheOptions, () =>
        this.companies.listPageByUser(userId, filters, pagination)
      );
    }
    return getOrSetCache(this.cache, cacheKey, cacheOptions, () =>
      this.companies.listByUser(userId, filters)
    );
  }
}

export class GetCompanyUseCase {
  constructor(
    private readonly companies: CompanyRepository,
    private readonly cache?: CachePort
  ) {}

  async execute(userId: string, companyId: string): Promise<CompanyDto> {
    const company = await getOrSetCache(
      this.cache,
      cacheKeys.companyDetail(userId, companyId),
      {
        ttlSeconds: CACHE_TTLS.workspace,
        scopes: [cacheScopes.companies(userId)]
      },
      async () => {
        const found = await this.companies.findById(userId, companyId);
        if (!found) {
          throw new DomainError('NOT_FOUND', 'Company not found.');
        }
        return found;
      }
    );
    return company;
  }
}

export class CreateCompanyUseCase {
  constructor(
    private readonly companies: CompanyRepository,
    private readonly cache?: CachePort
  ) {}

  async execute(userId: string, input: CreateCompanyInput): Promise<CompanyDto> {
    const created = await this.companies.create(userId, normalizeCreateCompanyInput(input));
    await invalidateCacheScopes(this.cache, [
      cacheScopes.companies(userId),
      cacheScopes.jobs(userId),
      cacheScopes.hrs(userId)
    ]);
    return created;
  }
}

export class UpdateCompanyUseCase {
  constructor(
    private readonly companies: CompanyRepository,
    private readonly cache?: CachePort
  ) {}

  async execute(
    userId: string,
    companyId: string,
    input: UpdateCompanyInput
  ): Promise<CompanyDto> {
    const sanitized: UpdateCompanyInput = {};

    if (input.name !== undefined) {
      sanitized.name = normalizeRequiredText(input.name, 'name');
    }
    if (input.industry !== undefined) {
      sanitized.industry = normalizeOptionalText(input.industry);
    }
    if (input.location !== undefined) {
      sanitized.location = normalizeOptionalText(input.location);
    }
    if (input.notes !== undefined) {
      sanitized.notes = normalizeOptionalText(input.notes);
    }

    const updated = await this.companies.update(userId, companyId, sanitized);
    if (!updated) {
      throw new DomainError('NOT_FOUND', 'Company not found.');
    }
    await invalidateCacheScopes(this.cache, [
      cacheScopes.companies(userId),
      cacheScopes.jobs(userId),
      cacheScopes.hrs(userId)
    ]);
    return updated;
  }
}

export class SetCompanyArchiveUseCase {
  constructor(
    private readonly companies: CompanyRepository,
    private readonly cache?: CachePort
  ) {}

  async execute(
    userId: string,
    companyId: string,
    rawArchived: unknown
  ): Promise<CompanyDto> {
    if (typeof rawArchived !== 'boolean') {
      throw new DomainError('VALIDATION', 'archived must be a boolean.');
    }
    const updated = await this.companies.setArchived(userId, companyId, rawArchived);
    if (!updated) {
      throw new DomainError('NOT_FOUND', 'Company not found.');
    }
    await invalidateCacheScopes(this.cache, [
      cacheScopes.companies(userId),
      cacheScopes.jobs(userId),
      cacheScopes.hrs(userId)
    ]);
    return updated;
  }
}
