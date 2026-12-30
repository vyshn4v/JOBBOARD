import type { HrContactDto } from '../types/index.js';

function deduplicateNonEmpty(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of values) {
    const trimmed = raw.trim();
    if (!trimmed) {
      continue;
    }
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  }
  return result;
}

export function getHrEmails(hr: Pick<HrContactDto, 'email' | 'emails'>): string[] {
  const fromList = Array.isArray(hr.emails) ? deduplicateNonEmpty(hr.emails) : [];
  if (fromList.length > 0) {
    return fromList;
  }
  return hr.email && hr.email.trim() ? [hr.email.trim()] : [];
}

export function getHrPhones(hr: Pick<HrContactDto, 'phone' | 'phones'>): string[] {
  const fromList = Array.isArray(hr.phones) ? deduplicateNonEmpty(hr.phones) : [];
  if (fromList.length > 0) {
    return fromList;
  }
  return hr.phone && hr.phone.trim() ? [hr.phone.trim()] : [];
}

export function toDraftContactValues(values: string[]): string[] {
  const cleaned = deduplicateNonEmpty(values);
  return cleaned.length > 0 ? cleaned : [''];
}

export function cleanDraftContactValues(values: string[]): string[] {
  return deduplicateNonEmpty(values);
}
