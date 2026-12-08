import type {
  ImportSolvedLeetCodeItemInput,
  LeetCodeDifficulty,
  LeetCodeTrack
} from '../contracts/leetcode.js';

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const POSITIVE_INT_PATTERN = /^[1-9]\d{0,6}$/;
const PROBLEM_URL_PATTERN = /leetcode\.com\/problems\/([a-z0-9-]+)/i;

function normalizeSlugCandidate(raw: unknown): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  const urlMatch = trimmed.match(PROBLEM_URL_PATTERN);
  const candidate = (urlMatch?.[1] ?? trimmed).replace(/^\/+|\/+$/g, '').toLowerCase();
  return SLUG_PATTERN.test(candidate) ? candidate : null;
}

function normalizeFrontendIdCandidate(raw: unknown): string | null {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw > 0) {
    return String(raw);
  }
  if (typeof raw !== 'string') {
    return null;
  }
  const cleaned = raw.trim().replace(/^#/, '');
  return POSITIVE_INT_PATTERN.test(cleaned) ? cleaned : null;
}

function normalizeDifficultyValue(raw: unknown): LeetCodeDifficulty | undefined {
  if (typeof raw === 'string') {
    const upper = raw.trim().toUpperCase();
    if (upper === 'EASY' || upper === 'MEDIUM' || upper === 'HARD') {
      return upper;
    }
    return undefined;
  }
  if (raw && typeof raw === 'object') {
    const level = (raw as { level?: unknown }).level;
    if (level === 1) {
      return 'EASY';
    }
    if (level === 2) {
      return 'MEDIUM';
    }
    if (level === 3) {
      return 'HARD';
    }
  }
  return undefined;
}

function normalizeTrackValue(raw: unknown): LeetCodeTrack | undefined {
  if (typeof raw !== 'string') {
    return undefined;
  }
  const upper = raw.trim().toUpperCase();
  return upper === 'JS' || upper === 'SQL' ? upper : undefined;
}

function isStatusSolved(record: Record<string, unknown>, strictAcOnly: boolean): boolean {
  const statusVal = record.status;
  const statusDisplayVal = record.statusDisplay;

  if (strictAcOnly) {
    return typeof statusVal === 'string' && statusVal.trim().toLowerCase() === 'ac';
  }

  if (typeof statusVal === 'string') {
    const lower = statusVal.trim().toLowerCase();
    return lower === 'ac' || lower === 'accepted' || lower === 'solved';
  }

  if (statusVal === null) {
    return false;
  }

  if (typeof statusDisplayVal === 'string') {
    const lower = statusDisplayVal.trim().toLowerCase();
    return lower === 'accepted' || lower === 'solved' || lower === 'ac';
  }

  return true;
}

function unwrapArrayEnvelope(parsed: unknown): { items: unknown[]; strictAcOnly: boolean } {
  if (Array.isArray(parsed)) {
    return { items: parsed, strictAcOnly: false };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { items: [], strictAcOnly: false };
  }

  const obj = parsed as Record<string, unknown>;
  if (Array.isArray(obj.stat_status_pairs)) {
    return { items: obj.stat_status_pairs, strictAcOnly: true };
  }

  const dataObj =
    obj.data && typeof obj.data === 'object'
      ? (obj.data as Record<string, unknown>)
      : null;
  if (dataObj) {
    const qList =
      dataObj.problemsetQuestionList && typeof dataObj.problemsetQuestionList === 'object'
        ? (dataObj.problemsetQuestionList as Record<string, unknown>)
        : null;
    if (qList && Array.isArray(qList.questions)) {
      return { items: qList.questions, strictAcOnly: false };
    }
    if (Array.isArray(dataObj.recentAcSubmissionList)) {
      return { items: dataObj.recentAcSubmissionList, strictAcOnly: false };
    }
    if (Array.isArray(dataObj.questions)) {
      return { items: dataObj.questions, strictAcOnly: false };
    }
  }

  const directKeys = ['questions', 'solved', 'solvedQuestions', 'items', 'problems', 'submissions'];
  for (const key of directKeys) {
    const candidate = obj[key];
    if (Array.isArray(candidate)) {
      return { items: candidate, strictAcOnly: false };
    }
  }

  return { items: [], strictAcOnly: false };
}

function extractEntry(
  rawItem: unknown,
  strictAcOnly: boolean
): ImportSolvedLeetCodeItemInput | null {
  if (typeof rawItem === 'string') {
    const slug = normalizeSlugCandidate(rawItem);
    if (slug) {
      return { titleSlug: slug };
    }
    const id = normalizeFrontendIdCandidate(rawItem);
    return id ? { frontendQuestionId: id } : null;
  }

  if (!rawItem || typeof rawItem !== 'object') {
    return null;
  }

  const record = rawItem as Record<string, unknown>;
  if (!isStatusSolved(record, strictAcOnly)) {
    return null;
  }

  const stat =
    record.stat && typeof record.stat === 'object'
      ? (record.stat as Record<string, unknown>)
      : null;

  const slug =
    normalizeSlugCandidate(record.titleSlug) ??
    normalizeSlugCandidate(record.title_slug) ??
    normalizeSlugCandidate(record.slug) ??
    normalizeSlugCandidate(stat?.question__title_slug) ??
    normalizeSlugCandidate(record.url) ??
    normalizeSlugCandidate(record.link) ??
    normalizeSlugCandidate(record.href);

  const frontendQuestionId =
    normalizeFrontendIdCandidate(record.frontendQuestionId) ??
    normalizeFrontendIdCandidate(record.frontend_question_id) ??
    normalizeFrontendIdCandidate(record.questionFrontendId) ??
    normalizeFrontendIdCandidate(stat?.frontend_question_id) ??
    normalizeFrontendIdCandidate(record.id);

  if (!slug && !frontendQuestionId) {
    return null;
  }

  const item: ImportSolvedLeetCodeItemInput = {};
  if (slug) {
    item.titleSlug = slug;
  }
  if (frontendQuestionId) {
    item.frontendQuestionId = frontendQuestionId;
  }

  const rawTitle = record.title ?? record.questionTitle ?? stat?.question__title;
  if (typeof rawTitle === 'string' && rawTitle.trim().length > 0) {
    item.title = rawTitle.trim().slice(0, 300);
  }

  const difficulty = normalizeDifficultyValue(record.difficulty);
  if (difficulty) {
    item.difficulty = difficulty;
  }

  const track = normalizeTrackValue(record.track);
  if (track) {
    item.track = track;
  }

  return item;
}

export function parseSolvedLeetCodeJson(rawText: string): ImportSolvedLeetCodeItemInput[] {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return [];
  }

  let parsedEntries: unknown[];
  let strictAcOnly = false;

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const parsed: unknown = JSON.parse(trimmed);
    const unwrapped = unwrapArrayEnvelope(parsed);
    parsedEntries = unwrapped.items;
    strictAcOnly = unwrapped.strictAcOnly;
  } else {
    parsedEntries = trimmed
      .split(/[\r\n,;]+/)
      .map((token) => token.trim())
      .filter((token) => token.length > 0);
  }

  const seen = new Set<string>();
  const results: ImportSolvedLeetCodeItemInput[] = [];

  for (const rawEntry of parsedEntries) {
    const extracted = extractEntry(rawEntry, strictAcOnly);
    if (!extracted) {
      continue;
    }
    const dedupeKey = extracted.titleSlug
      ? `slug:${extracted.titleSlug}`
      : `id:${extracted.frontendQuestionId ?? ''}`;
    if (seen.has(dedupeKey)) {
      continue;
    }
    seen.add(dedupeKey);
    results.push(extracted);
  }

  return results;
}
