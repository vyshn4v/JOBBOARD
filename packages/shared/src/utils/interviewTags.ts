import type { InterviewTagDto } from '../contracts/interviewBank.js';

export const MAX_INTERVIEW_TAGS_PER_QUESTION = 12;
export const MAX_INTERVIEW_TAG_LENGTH = 40;

export const SUGGESTED_INTERVIEW_TAGS = [
  'js',
  'sql',
  'dsa',
  'ts',
  'react',
  'node',
  'system-design',
  'postgresql',
  'behavioral'
] as const;

export function normalizeInterviewTagSlug(raw: string): string | null {
  const normalized = raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9+#.-]/g, '')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');

  if (normalized.length === 0 || normalized.length > MAX_INTERVIEW_TAG_LENGTH) {
    return null;
  }
  return normalized;
}

export function normalizeInterviewTag(raw: string): InterviewTagDto | null {
  const slug = normalizeInterviewTagSlug(raw);
  if (!slug) {
    return null;
  }
  return {
    slug,
    label: slug
  };
}

export function normalizeInterviewTagList(rawTags: readonly string[]): InterviewTagDto[] {
  const seen = new Set<string>();
  const result: InterviewTagDto[] = [];

  for (const raw of rawTags) {
    const parts = raw.split(',');
    for (const part of parts) {
      const normalized = normalizeInterviewTag(part);
      if (!normalized || seen.has(normalized.slug)) {
        continue;
      }
      seen.add(normalized.slug);
      result.push(normalized);
      if (result.length >= MAX_INTERVIEW_TAGS_PER_QUESTION) {
        return result;
      }
    }
  }

  return result;
}

export function parseInterviewTagSlugsQuery(raw: string | null | undefined): string[] {
  if (!raw) {
    return [];
  }
  return normalizeInterviewTagList(raw.split(',')).map((tag) => tag.slug);
}
