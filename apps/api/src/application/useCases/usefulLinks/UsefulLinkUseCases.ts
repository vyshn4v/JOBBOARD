import type {
  CreateUsefulLinkInput,
  UpdateUsefulLinkInput,
  UsefulLinkDto,
  UsefulLinkListResponseDto,
  UsefulLinkReadFilter,
  UsefulLinkSort
} from '@jobboard/shared';
import { DomainError } from '../../../domain/errors/DomainError.js';
import type { UsefulLinkRepository } from '../../../domain/repositories/UsefulLinkRepository.js';
import {
  normalizeOptionalText,
  normalizeRequiredHttpUrl,
  normalizeRequiredText
} from '../../validation/inputValidators.js';

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

export interface ListUsefulLinksQuery {
  query?: string | undefined;
  readStatus?: string | undefined;
  sort?: string | undefined;
  page?: string | undefined;
  limit?: string | undefined;
}

function parsePositiveInt(raw: string | undefined, fallback: number, max?: number): number {
  if (!raw || raw.trim().length === 0) {
    return fallback;
  }
  const parsed = Number.parseInt(raw.trim(), 10);
  if (Number.isNaN(parsed) || parsed < 1) {
    return fallback;
  }
  return max !== undefined ? Math.min(parsed, max) : parsed;
}

function normalizeSort(raw: string | undefined): UsefulLinkSort {
  if (raw === 'oldest' || raw === 'title' || raw === 'recent') {
    return raw;
  }
  return 'recent';
}

function normalizeReadFilter(raw: string | undefined): UsefulLinkReadFilter {
  const upper = raw?.trim().toUpperCase();
  if (upper === 'UNREAD' || upper === 'READ') {
    return upper;
  }
  return 'ALL';
}

export class ListUsefulLinksUseCase {
  constructor(private readonly repository: UsefulLinkRepository) {}

  async execute(
    userId: string,
    query: ListUsefulLinksQuery
  ): Promise<UsefulLinkListResponseDto> {
    const trimmedQuery = query.query?.trim();
    return this.repository.listByUser(userId, {
      query: trimmedQuery && trimmedQuery.length > 0 ? trimmedQuery : undefined,
      readStatus: normalizeReadFilter(query.readStatus),
      sort: normalizeSort(query.sort),
      page: parsePositiveInt(query.page, DEFAULT_PAGE),
      limit: parsePositiveInt(query.limit, DEFAULT_LIMIT, MAX_LIMIT)
    });
  }
}

export class CreateUsefulLinkUseCase {
  constructor(private readonly repository: UsefulLinkRepository) {}

  async execute(userId: string, input: CreateUsefulLinkInput): Promise<UsefulLinkDto> {
    const title = normalizeRequiredText(input.title, 'Title');
    const url = normalizeRequiredHttpUrl(input.url, 'URL');
    const parentId = normalizeOptionalText(input.parentId);
    return this.repository.create(userId, { title, url, parentId });
  }
}

export class UpdateUsefulLinkUseCase {
  constructor(private readonly repository: UsefulLinkRepository) {}

  async execute(
    userId: string,
    linkId: string,
    input: UpdateUsefulLinkInput
  ): Promise<UsefulLinkDto> {
    const normalizedId = normalizeRequiredText(linkId, 'Link ID');
    const title =
      input.title !== undefined ? normalizeRequiredText(input.title, 'Title') : undefined;
    const url =
      input.url !== undefined ? normalizeRequiredHttpUrl(input.url, 'URL') : undefined;
    let isRead: boolean | undefined;
    if (input.isRead !== undefined) {
      if (typeof input.isRead !== 'boolean') {
        throw new DomainError('VALIDATION', 'Read status must be a boolean.');
      }
      isRead = input.isRead;
    }

    if (title === undefined && url === undefined && isRead === undefined) {
      throw new DomainError('VALIDATION', 'Provide a title, URL, or read status to update.');
    }

    const updated = await this.repository.update(userId, normalizedId, { title, url, isRead });
    if (!updated) {
      throw new DomainError('NOT_FOUND', 'Useful link not found.');
    }
    return updated;
  }
}

export class DeleteUsefulLinkUseCase {
  constructor(private readonly repository: UsefulLinkRepository) {}

  async execute(userId: string, linkId: string): Promise<void> {
    const normalizedId = normalizeRequiredText(linkId, 'Link ID');
    const deleted = await this.repository.delete(userId, normalizedId);
    if (!deleted) {
      throw new DomainError('NOT_FOUND', 'Useful link not found.');
    }
  }
}
