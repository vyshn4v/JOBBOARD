import {
  LEETCODE_DIFFICULTIES,
  type ImportSolvedLeetCodeItemInput,
  type LeetCodeDifficulty,
  type LeetCodeTrack
} from '../contracts/leetcode.js';

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const POSITIVE_INT_PATTERN = /^[1-9]\d{0,6}$/;
const ISO_DATETIME_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/;

const ROOT_ENVELOPE_KEYS = new Set(['data', 'userProgressQuestionList', 'questions', 'totalNum', 'hasMore']);
const DATA_ENVELOPE_KEYS = new Set(['userProgressQuestionList']);
const PROGRESS_LIST_KEYS = new Set(['questions', 'totalNum', 'hasMore']);
const QUESTION_ITEM_KEYS = new Set([
  'translatedTitle',
  'frontendId',
  'title',
  'titleSlug',
  'difficulty',
  'lastSubmittedAt',
  'numSubmitted',
  'questionStatus',
  'lastResult',
  'topicTags'
]);
const TOPIC_TAG_KEYS = new Set(['name', 'slug', 'nameTranslated']);
const QUESTION_STATUSES = new Set(['SOLVED', 'ATTEMPTED', 'TO_DO', 'TODO', 'NOT_STARTED']);

export class LeetCodeImportSchemaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LeetCodeImportSchemaError';
  }
}

export function parseIsoTimestampString(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (!ISO_DATETIME_PATTERN.test(trimmed)) {
    return null;
  }
  const parsedMs = Date.parse(trimmed);
  if (!Number.isFinite(parsedMs)) {
    return null;
  }
  return new Date(parsedMs).toISOString();
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assertAllowedKeys(
  record: Record<string, unknown>,
  allowed: ReadonlySet<string>,
  location: string
): void {
  for (const key of Object.keys(record)) {
    if (!allowed.has(key)) {
      throw new LeetCodeImportSchemaError(`${location}: unexpected property "${key}".`);
    }
  }
}

function unwrapQuestionArray(parsed: unknown): unknown[] {
  if (Array.isArray(parsed)) {
    if (parsed.length === 0) {
      throw new LeetCodeImportSchemaError('JSON array must contain at least one question object.');
    }
    return parsed;
  }

  if (!isPlainObject(parsed)) {
    throw new LeetCodeImportSchemaError(
      'JSON must be an array of question objects or a userProgressQuestionList response.'
    );
  }

  assertAllowedKeys(parsed, ROOT_ENVELOPE_KEYS, 'Root payload');

  let questionsCandidate: unknown;
  if ('data' in parsed) {
    if (Object.keys(parsed).length !== 1) {
      throw new LeetCodeImportSchemaError(
        'Root payload with "data" cannot contain other top-level properties.'
      );
    }
    if (!isPlainObject(parsed.data)) {
      throw new LeetCodeImportSchemaError('"data" must be an object.');
    }
    assertAllowedKeys(parsed.data, DATA_ENVELOPE_KEYS, 'data');
    if (!isPlainObject(parsed.data.userProgressQuestionList)) {
      throw new LeetCodeImportSchemaError('"data.userProgressQuestionList" must be an object.');
    }
    assertAllowedKeys(
      parsed.data.userProgressQuestionList,
      PROGRESS_LIST_KEYS,
      'data.userProgressQuestionList'
    );
    questionsCandidate = parsed.data.userProgressQuestionList.questions;
  } else if ('userProgressQuestionList' in parsed) {
    if (Object.keys(parsed).length !== 1) {
      throw new LeetCodeImportSchemaError(
        'Root payload with "userProgressQuestionList" cannot contain other top-level properties.'
      );
    }
    if (!isPlainObject(parsed.userProgressQuestionList)) {
      throw new LeetCodeImportSchemaError('"userProgressQuestionList" must be an object.');
    }
    assertAllowedKeys(
      parsed.userProgressQuestionList,
      PROGRESS_LIST_KEYS,
      'userProgressQuestionList'
    );
    questionsCandidate = parsed.userProgressQuestionList.questions;
  } else if ('questions' in parsed) {
    assertAllowedKeys(parsed, PROGRESS_LIST_KEYS, 'Root payload');
    questionsCandidate = parsed.questions;
  } else {
    throw new LeetCodeImportSchemaError(
      'Root payload must contain "questions", "userProgressQuestionList", or "data.userProgressQuestionList".'
    );
  }

  if (!Array.isArray(questionsCandidate)) {
    throw new LeetCodeImportSchemaError('"questions" must be an array.');
  }
  if (questionsCandidate.length === 0) {
    throw new LeetCodeImportSchemaError('"questions" array cannot be empty.');
  }
  return questionsCandidate;
}

function validateTopicTags(rawTags: unknown, itemLocation: string): LeetCodeTrack {
  if (!Array.isArray(rawTags)) {
    throw new LeetCodeImportSchemaError(`${itemLocation}: "topicTags" must be an array.`);
  }

  let track: LeetCodeTrack = 'JS';
  for (let tagIndex = 0; tagIndex < rawTags.length; tagIndex += 1) {
    const rawTag = rawTags[tagIndex];
    const tagLocation = `${itemLocation}.topicTags[${tagIndex}]`;
    if (!isPlainObject(rawTag)) {
      throw new LeetCodeImportSchemaError(`${tagLocation}: must be an object.`);
    }
    assertAllowedKeys(rawTag, TOPIC_TAG_KEYS, tagLocation);

    if (typeof rawTag.name !== 'string' || rawTag.name.trim().length === 0) {
      throw new LeetCodeImportSchemaError(`${tagLocation}: "name" must be a non-empty string.`);
    }
    if (typeof rawTag.slug !== 'string' || !SLUG_PATTERN.test(rawTag.slug.trim())) {
      throw new LeetCodeImportSchemaError(
        `${tagLocation}: "slug" must be a lowercase hyphenated slug.`
      );
    }
    if (
      'nameTranslated' in rawTag &&
      rawTag.nameTranslated !== null &&
      typeof rawTag.nameTranslated !== 'string'
    ) {
      throw new LeetCodeImportSchemaError(
        `${tagLocation}: "nameTranslated" must be a string or null.`
      );
    }

    if (rawTag.slug.trim() === 'database') {
      track = 'SQL';
    }
  }

  return track;
}

function validateAndExtractItem(
  rawItem: unknown,
  index: number
): ImportSolvedLeetCodeItemInput | null {
  const itemLocation = `Item #${index + 1}`;
  if (!isPlainObject(rawItem)) {
    throw new LeetCodeImportSchemaError(`${itemLocation}: must be a JSON object.`);
  }
  assertAllowedKeys(rawItem, QUESTION_ITEM_KEYS, itemLocation);

  if (
    'translatedTitle' in rawItem &&
    rawItem.translatedTitle !== null &&
    typeof rawItem.translatedTitle !== 'string'
  ) {
    throw new LeetCodeImportSchemaError(
      `${itemLocation}: "translatedTitle" must be a string or null.`
    );
  }

  if (
    typeof rawItem.frontendId !== 'string' ||
    !POSITIVE_INT_PATTERN.test(rawItem.frontendId.trim())
  ) {
    throw new LeetCodeImportSchemaError(
      `${itemLocation}: "frontendId" must be a positive integer string.`
    );
  }

  if (
    typeof rawItem.title !== 'string' ||
    rawItem.title.trim().length === 0 ||
    rawItem.title.trim().length > 300
  ) {
    throw new LeetCodeImportSchemaError(
      `${itemLocation}: "title" must be a non-empty string up to 300 characters.`
    );
  }

  if (typeof rawItem.titleSlug !== 'string' || !SLUG_PATTERN.test(rawItem.titleSlug.trim())) {
    throw new LeetCodeImportSchemaError(
      `${itemLocation}: "titleSlug" must be a valid lowercase LeetCode slug.`
    );
  }

  if (
    typeof rawItem.difficulty !== 'string' ||
    !(LEETCODE_DIFFICULTIES as readonly string[]).includes(rawItem.difficulty)
  ) {
    throw new LeetCodeImportSchemaError(
      `${itemLocation}: "difficulty" must be one of EASY, MEDIUM, or HARD.`
    );
  }

  if (
    typeof rawItem.questionStatus !== 'string' ||
    !QUESTION_STATUSES.has(rawItem.questionStatus)
  ) {
    throw new LeetCodeImportSchemaError(
      `${itemLocation}: "questionStatus" must be SOLVED, ATTEMPTED, TO_DO, or NOT_STARTED.`
    );
  }

  if (
    typeof rawItem.numSubmitted !== 'number' ||
    !Number.isInteger(rawItem.numSubmitted) ||
    rawItem.numSubmitted < 0
  ) {
    throw new LeetCodeImportSchemaError(
      `${itemLocation}: "numSubmitted" must be a non-negative integer.`
    );
  }

  if (!('lastResult' in rawItem)) {
    throw new LeetCodeImportSchemaError(`${itemLocation}: "lastResult" is required.`);
  }
  if (
    rawItem.lastResult !== null &&
    (typeof rawItem.lastResult !== 'string' || rawItem.lastResult.trim().length === 0)
  ) {
    throw new LeetCodeImportSchemaError(
      `${itemLocation}: "lastResult" must be a non-empty string or null.`
    );
  }

  if (!('lastSubmittedAt' in rawItem)) {
    throw new LeetCodeImportSchemaError(`${itemLocation}: "lastSubmittedAt" is required.`);
  }
  const parsedSubmittedAt =
    rawItem.lastSubmittedAt === null ? null : parseIsoTimestampString(rawItem.lastSubmittedAt);
  if (rawItem.lastSubmittedAt !== null && parsedSubmittedAt === null) {
    throw new LeetCodeImportSchemaError(
      `${itemLocation}: "lastSubmittedAt" must be a valid ISO-8601 timestamp with timezone offset.`
    );
  }

  const track = validateTopicTags(rawItem.topicTags, itemLocation);

  if (rawItem.questionStatus !== 'SOLVED') {
    return null;
  }

  if (rawItem.numSubmitted < 1) {
    throw new LeetCodeImportSchemaError(
      `${itemLocation}: solved question must have "numSubmitted" >= 1.`
    );
  }
  if (parsedSubmittedAt === null) {
    throw new LeetCodeImportSchemaError(
      `${itemLocation}: solved question must include a valid "lastSubmittedAt" timestamp.`
    );
  }

  return {
    titleSlug: rawItem.titleSlug.trim(),
    frontendQuestionId: rawItem.frontendId.trim(),
    title: rawItem.title.trim(),
    difficulty: rawItem.difficulty as LeetCodeDifficulty,
    track,
    solvedAt: parsedSubmittedAt
  };
}

export function parseSolvedLeetCodeJson(rawText: string): ImportSolvedLeetCodeItemInput[] {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return [];
  }

  const parsed: unknown = JSON.parse(trimmed);
  const rawQuestions = unwrapQuestionArray(parsed);

  const bySlug = new Map<string, ImportSolvedLeetCodeItemInput>();
  for (let index = 0; index < rawQuestions.length; index += 1) {
    const validated = validateAndExtractItem(rawQuestions[index], index);
    if (!validated) {
      continue;
    }

    const existing = bySlug.get(validated.titleSlug);
    if (!existing || Date.parse(validated.solvedAt) > Date.parse(existing.solvedAt)) {
      bySlug.set(validated.titleSlug, validated);
    }
  }

  return Array.from(bySlug.values());
}
