import { DomainError } from '../../domain/errors/DomainError.js';

const DATE_ISO_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const POSITIVE_INT_PATTERN = /^\d+$/;
const DEFAULT_PAGINATION_PAGE = 1;
const DEFAULT_PAGINATION_LIMIT = 10;
const MAX_PAGINATION_LIMIT = 100;

export function normalizeRequiredText(value: unknown, fieldName: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new DomainError('VALIDATION', `${fieldName} is required.`);
  }
  return value.trim();
}

export function normalizeOptionalText(value: unknown): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    throw new DomainError('VALIDATION', 'Expected string value.');
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function normalizeOptionalUrl(value: unknown, fieldName: string): string | null {
  const trimmed = normalizeOptionalText(value);
  if (!trimmed) {
    return null;
  }
  return normalizeRequiredHttpUrl(trimmed, fieldName);
}

export function normalizeRequiredHttpUrl(value: unknown, fieldName: string): string {
  const raw = normalizeRequiredText(value, fieldName);
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new DomainError('VALIDATION', `${fieldName} must use http or https.`);
    }
    return parsed.href;
  } catch (error) {
    if (error instanceof DomainError) {
      throw error;
    }
    throw new DomainError('VALIDATION', `${fieldName} must be a valid URL.`);
  }
}

export function normalizeOptionalIsoDate(value: unknown, fieldName: string): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string' || !DATE_ISO_PATTERN.test(value.trim())) {
    throw new DomainError('VALIDATION', `${fieldName} must be formatted as YYYY-MM-DD.`);
  }
  const trimmed = value.trim();
  const parsed = new Date(`${trimmed}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== trimmed) {
    throw new DomainError('VALIDATION', `${fieldName} is not a valid calendar date.`);
  }
  return trimmed;
}

export function normalizeIdList(value: unknown, fieldName: string): string[] {
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw new DomainError('VALIDATION', `${fieldName} must be an array.`);
  }
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string' || item.trim().length === 0) {
      throw new DomainError('VALIDATION', `${fieldName} entries must be non-empty strings.`);
    }
    const trimmed = item.trim();
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      result.push(trimmed);
    }
  }
  return result;
}

export function parseOptionalPagination(
  rawPage: string | undefined,
  rawLimit: string | undefined,
  defaultLimit: number = DEFAULT_PAGINATION_LIMIT,
  maxLimit: number = MAX_PAGINATION_LIMIT
): { page: number; limit: number } | undefined {
  const pageText = rawPage?.trim();
  const limitText = rawLimit?.trim();
  if (!pageText && !limitText) {
    return undefined;
  }

  let page = DEFAULT_PAGINATION_PAGE;
  if (pageText) {
    if (!POSITIVE_INT_PATTERN.test(pageText)) {
      throw new DomainError('VALIDATION', 'page must be a positive integer.');
    }
    page = Number.parseInt(pageText, 10);
    if (!Number.isSafeInteger(page) || page < 1) {
      throw new DomainError('VALIDATION', 'page must be a positive integer.');
    }
  }

  let limit = defaultLimit;
  if (limitText) {
    if (!POSITIVE_INT_PATTERN.test(limitText)) {
      throw new DomainError('VALIDATION', `limit must be between 1 and ${maxLimit}.`);
    }
    limit = Number.parseInt(limitText, 10);
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > maxLimit) {
      throw new DomainError('VALIDATION', `limit must be between 1 and ${maxLimit}.`);
    }
  }

  return { page, limit };
}
