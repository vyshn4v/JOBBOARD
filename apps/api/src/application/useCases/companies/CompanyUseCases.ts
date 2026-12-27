import {
  WEBSITE_LABELS,
  type CompanyDto,
  type CreateCompanyInput,
  type PaginatedResponseDto,
  type UpdateCompanyInput
} from '@jobboard/shared';
import { DomainError } from '../../../domain/errors/DomainError.js';
import type { CompanyRepository } from '../../../domain/repositories/CompanyRepository.js';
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

export class ListCompaniesUseCase {
  constructor(private readonly companies: CompanyRepository) {}

  async execute(
    userId: string,
    rawFilters?: {
      query?: string | undefined;
      archived?: string | undefined;
      page?: string | undefined;
      limit?: string | undefined;
    }
  ): Promise<CompanyDto[] | PaginatedResponseDto<CompanyDto>> {
    const filters: { query?: string; archived?: boolean } = {};
    const archived = normalizeOptionalText(rawFilters?.archived);
    if (archived) {
      if (archived !== 'true' && archived !== 'false') {
        throw new DomainError('VALIDATION', 'archived must be true or false.');
      }
      filters.archived = archived === 'true';
    }
    const normalizedQuery = normalizeOptionalText(rawFilters?.query);
    if (normalizedQuery) {
      filters.query = normalizedQuery;
    }
    const pagination = parseOptionalPagination(rawFilters?.page, rawFilters?.limit);
    if (pagination) {
      return this.companies.listPageByUser(userId, filters, pagination);
    }
    return this.companies.listByUser(userId, filters);
  }
}

export class GetCompanyUseCase {
  constructor(private readonly companies: CompanyRepository) {}

  async execute(userId: string, companyId: string): Promise<CompanyDto> {
    const company = await this.companies.findById(userId, companyId);
    if (!company) {
      throw new DomainError('NOT_FOUND', 'Company not found.');
    }
    return company;
  }
}

export class CreateCompanyUseCase {
  constructor(private readonly companies: CompanyRepository) {}

  async execute(userId: string, input: CreateCompanyInput): Promise<CompanyDto> {
    return this.companies.create(userId, normalizeCreateCompanyInput(input));
  }
}

export class UpdateCompanyUseCase {
  constructor(private readonly companies: CompanyRepository) {}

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
    return updated;
  }
}

export class SetCompanyArchiveUseCase {
  constructor(private readonly companies: CompanyRepository) {}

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
    return updated;
  }
}
