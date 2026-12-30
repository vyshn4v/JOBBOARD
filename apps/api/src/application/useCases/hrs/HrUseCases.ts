import type {
  CreateHrContactInput,
  HrContactDto,
  PaginatedResponseDto,
  UpdateHrContactInput
} from '@jobboard/shared';
import { DomainError } from '../../../domain/errors/DomainError.js';
import type { HrRepository } from '../../../domain/repositories/HrRepository.js';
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

const SIMPLE_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_CONTACT_METHODS = 20;

function normalizeOptionalEmail(value: unknown): string | null {
  const email = normalizeOptionalText(value);
  if (!email) {
    return null;
  }
  if (!SIMPLE_EMAIL_PATTERN.test(email)) {
    throw new DomainError('VALIDATION', 'email must be a valid email address.');
  }
  return email;
}

function normalizeEmailList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    throw new DomainError('VALIDATION', 'emails must be an array.');
  }
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') {
      throw new DomainError('VALIDATION', 'emails entries must be strings.');
    }
    const trimmed = item.trim();
    if (!trimmed) {
      continue;
    }
    if (!SIMPLE_EMAIL_PATTERN.test(trimmed)) {
      throw new DomainError('VALIDATION', 'All email addresses must be valid.');
    }
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  }
  if (result.length > MAX_CONTACT_METHODS) {
    throw new DomainError(
      'VALIDATION',
      `At most ${MAX_CONTACT_METHODS} email addresses are allowed per HR contact.`
    );
  }
  return result;
}

function normalizePhoneList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    throw new DomainError('VALIDATION', 'phones must be an array.');
  }
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') {
      throw new DomainError('VALIDATION', 'phones entries must be strings.');
    }
    const trimmed = item.trim();
    if (!trimmed) {
      continue;
    }
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  }
  if (result.length > MAX_CONTACT_METHODS) {
    throw new DomainError(
      'VALIDATION',
      `At most ${MAX_CONTACT_METHODS} phone numbers are allowed per HR contact.`
    );
  }
  return result;
}

export function normalizeCreateHrInput(
  input: CreateHrContactInput
): CreateHrContactInput {
  let emails: string[];
  if (input.emails !== undefined) {
    emails = normalizeEmailList(input.emails);
  } else {
    const singleEmail = normalizeOptionalEmail(input.email);
    emails = singleEmail ? [singleEmail] : [];
  }

  let phones: string[];
  if (input.phones !== undefined) {
    phones = normalizePhoneList(input.phones);
  } else {
    const singlePhone = normalizeOptionalText(input.phone);
    phones = singlePhone ? [singlePhone] : [];
  }

  return {
    companyId: normalizeOptionalText(input.companyId),
    fullName: normalizeRequiredText(input.fullName, 'fullName'),
    email: emails[0] ?? null,
    emails,
    phone: phones[0] ?? null,
    phones,
    linkedinUrl: normalizeOptionalUrl(input.linkedinUrl, 'linkedinUrl'),
    roleTitle: normalizeOptionalText(input.roleTitle),
    notes: normalizeOptionalText(input.notes)
  };
}

export class ListHrContactsUseCase {
  constructor(
    private readonly hrs: HrRepository,
    private readonly cache?: CachePort
  ) {}

  async execute(
    userId: string,
    filters?: {
      companyId?: string | undefined;
      query?: string | undefined;
      archived?: string | undefined;
      page?: string | undefined;
      limit?: string | undefined;
    }
  ): Promise<HrContactDto[] | PaginatedResponseDto<HrContactDto>> {
    const normalizedFilters: { companyId?: string; query?: string; archived?: boolean } = {};
    const archived = normalizeOptionalText(filters?.archived);
    if (archived) {
      if (archived !== 'true' && archived !== 'false') {
        throw new DomainError('VALIDATION', 'archived must be true or false.');
      }
      normalizedFilters.archived = archived === 'true';
    }
    const companyId = normalizeOptionalText(filters?.companyId);
    const query = normalizeOptionalText(filters?.query);
    if (companyId) {
      normalizedFilters.companyId = companyId;
    }
    if (query) {
      normalizedFilters.query = query;
    }
    const pagination = parseOptionalPagination(filters?.page, filters?.limit);
    const cacheKey = cacheKeys.hrsList(userId, {
      archived: normalizedFilters.archived ?? false,
      companyId: normalizedFilters.companyId,
      query: normalizedFilters.query?.toLowerCase(),
      page: pagination?.page,
      limit: pagination?.limit
    });
    const cacheOptions = {
      ttlSeconds: CACHE_TTLS.workspace,
      scopes: [cacheScopes.hrs(userId)]
    };
    if (pagination) {
      return getOrSetCache(this.cache, cacheKey, cacheOptions, () =>
        this.hrs.listPageByUser(userId, normalizedFilters, pagination)
      );
    }
    return getOrSetCache(this.cache, cacheKey, cacheOptions, () =>
      this.hrs.listByUser(userId, normalizedFilters)
    );
  }
}

export class GetHrContactUseCase {
  constructor(
    private readonly hrs: HrRepository,
    private readonly cache?: CachePort
  ) {}

  async execute(userId: string, hrId: string): Promise<HrContactDto> {
    return getOrSetCache(
      this.cache,
      cacheKeys.hrDetail(userId, hrId),
      {
        ttlSeconds: CACHE_TTLS.workspace,
        scopes: [cacheScopes.hrs(userId)]
      },
      async () => {
        const hr = await this.hrs.findById(userId, hrId);
        if (!hr) {
          throw new DomainError('NOT_FOUND', 'HR contact not found.');
        }
        return hr;
      }
    );
  }
}

export class CreateHrContactUseCase {
  constructor(
    private readonly hrs: HrRepository,
    private readonly cache?: CachePort
  ) {}

  async execute(userId: string, input: CreateHrContactInput): Promise<HrContactDto> {
    const created = await this.hrs.create(userId, normalizeCreateHrInput(input));
    await invalidateCacheScopes(this.cache, [
      cacheScopes.hrs(userId),
      cacheScopes.companies(userId),
      cacheScopes.jobs(userId)
    ]);
    return created;
  }
}

export class UpdateHrContactUseCase {
  constructor(
    private readonly hrs: HrRepository,
    private readonly cache?: CachePort
  ) {}

  async execute(
    userId: string,
    hrId: string,
    input: UpdateHrContactInput
  ): Promise<HrContactDto> {
    const sanitized: UpdateHrContactInput = {};

    if (input.companyId !== undefined) {
      sanitized.companyId = normalizeOptionalText(input.companyId);
    }
    if (input.fullName !== undefined) {
      sanitized.fullName = normalizeRequiredText(input.fullName, 'fullName');
    }
    if (input.emails !== undefined) {
      const emails = normalizeEmailList(input.emails);
      sanitized.emails = emails;
      sanitized.email = emails[0] ?? null;
    } else if (input.email !== undefined) {
      sanitized.email = normalizeOptionalEmail(input.email);
    }
    if (input.phones !== undefined) {
      const phones = normalizePhoneList(input.phones);
      sanitized.phones = phones;
      sanitized.phone = phones[0] ?? null;
    } else if (input.phone !== undefined) {
      sanitized.phone = normalizeOptionalText(input.phone);
    }
    if (input.linkedinUrl !== undefined) {
      sanitized.linkedinUrl = normalizeOptionalUrl(input.linkedinUrl, 'linkedinUrl');
    }
    if (input.roleTitle !== undefined) {
      sanitized.roleTitle = normalizeOptionalText(input.roleTitle);
    }
    if (input.notes !== undefined) {
      sanitized.notes = normalizeOptionalText(input.notes);
    }

    const updated = await this.hrs.update(userId, hrId, sanitized);
    if (!updated) {
      throw new DomainError('NOT_FOUND', 'HR contact not found.');
    }
    await invalidateCacheScopes(this.cache, [
      cacheScopes.hrs(userId),
      cacheScopes.companies(userId),
      cacheScopes.jobs(userId)
    ]);
    return updated;
  }
}

export class SetHrArchiveUseCase {
  constructor(
    private readonly hrs: HrRepository,
    private readonly cache?: CachePort
  ) {}

  async execute(
    userId: string,
    hrId: string,
    rawArchived: unknown
  ): Promise<HrContactDto> {
    if (typeof rawArchived !== 'boolean') {
      throw new DomainError('VALIDATION', 'archived must be a boolean.');
    }
    const updated = await this.hrs.setArchived(userId, hrId, rawArchived);
    if (!updated) {
      throw new DomainError('NOT_FOUND', 'HR contact not found.');
    }
    await invalidateCacheScopes(this.cache, [
      cacheScopes.hrs(userId),
      cacheScopes.companies(userId),
      cacheScopes.jobs(userId)
    ]);
    return updated;
  }
}
