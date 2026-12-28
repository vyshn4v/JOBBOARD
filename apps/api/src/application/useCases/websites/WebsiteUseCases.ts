import type { CompanyWebsiteDto, CreateWebsiteInput } from '@jobboard/shared';
import { DomainError } from '../../../domain/errors/DomainError.js';
import type { WebsiteRepository } from '../../../domain/repositories/WebsiteRepository.js';
import type { CachePort } from '../../../domain/services/CachePort.js';
import { cacheScopes, invalidateCacheScopes } from '../../cache/cacheKeys.js';
import {
  normalizeOptionalText,
  normalizeRequiredHttpUrl
} from '../../validation/inputValidators.js';
import { normalizeWebsiteLabel } from '../companies/CompanyUseCases.js';

export class ListWebsitesUseCase {
  constructor(private readonly websites: WebsiteRepository) {}

  async execute(userId: string, companyId?: string): Promise<CompanyWebsiteDto[]> {
    const normalizedCompanyId = normalizeOptionalText(companyId) ?? undefined;
    return this.websites.listByUser(userId, normalizedCompanyId);
  }
}

export class CreateWebsiteUseCase {
  constructor(
    private readonly websites: WebsiteRepository,
    private readonly cache?: CachePort
  ) {}

  async execute(
    userId: string,
    companyId: string,
    input: CreateWebsiteInput
  ): Promise<CompanyWebsiteDto> {
    const url = normalizeRequiredHttpUrl(input.url, 'url');
    const label = normalizeWebsiteLabel(input.label);
    const payload: CreateWebsiteInput = { url, label };
    if (input.isPrimary !== undefined) {
      if (typeof input.isPrimary !== 'boolean') {
        throw new DomainError('VALIDATION', 'isPrimary must be a boolean.');
      }
      payload.isPrimary = input.isPrimary;
    }
    const created = await this.websites.createForCompany(userId, companyId, payload);
    await invalidateCacheScopes(this.cache, [
      cacheScopes.companies(userId),
      cacheScopes.jobs(userId)
    ]);
    return created;
  }
}

export class DeleteWebsiteUseCase {
  constructor(
    private readonly websites: WebsiteRepository,
    private readonly cache?: CachePort
  ) {}

  async execute(userId: string, websiteId: string): Promise<void> {
    const deleted = await this.websites.delete(userId, websiteId);
    if (!deleted) {
      throw new DomainError('NOT_FOUND', 'Company website not found.');
    }
    await invalidateCacheScopes(this.cache, [
      cacheScopes.companies(userId),
      cacheScopes.jobs(userId)
    ]);
  }
}
