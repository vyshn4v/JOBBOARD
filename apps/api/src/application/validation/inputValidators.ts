import { DomainError } from '../../domain/errors/DomainError.js';

const DATE_ISO_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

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
