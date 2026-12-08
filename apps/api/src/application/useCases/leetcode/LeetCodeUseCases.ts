import {
  LEETCODE_DIFFICULTIES,
  LEETCODE_STATUSES,
  LEETCODE_TRACKS,
  type ImportSolvedLeetCodeQuestionsInput,
  type ImportSolvedLeetCodeQuestionsResultDto,
  type LeetCodeCatalogSyncResultDto,
  type LeetCodeDashboardDto,
  type LeetCodeDifficulty,
  type LeetCodeQuestionDto,
  type LeetCodeSearchResponseDto,
  type LeetCodeStatus,
  type LeetCodeTagDto,
  type LeetCodeTrack,
  type SaveLeetCodeQuestionInput,
  type UpdateLeetCodeQuestionInput
} from '@jobboard/shared';
import { DomainError } from '../../../domain/errors/DomainError.js';
import type {
  ImportSolvedBatchItem,
  LeetCodeBoardFilters,
  LeetCodeCatalogSearchFilters,
  LeetCodeRepository,
  UpsertBoardQuestionParams
} from '../../../domain/repositories/LeetCodeRepository.js';
import type { LeetCodeCatalogPort } from '../../../domain/services/LeetCodeCatalogPort.js';
import {
  normalizeOptionalText,
  normalizeRequiredText
} from '../../validation/inputValidators.js';

export const DEFAULT_CATALOG_STALE_MS = 6 * 60 * 60 * 1000;
const SYNC_BATCH_SIZE = 100;
const MAX_SYNC_ITEMS = 15_000;
const MAX_IMPORT_BATCH_ITEMS = 250;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const POSITIVE_ID_PATTERN = /^[1-9]\d{0,6}$/;

function isValidEnumValue<T extends string>(
  allowed: readonly T[],
  value: unknown
): value is T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value);
}

function normalizeTitleSlug(rawSlug: string): string {
  const trimmed = normalizeRequiredText(rawSlug, 'titleSlug');
  const problemPathMatch = trimmed.match(/leetcode\.com\/problems\/([^/?#]+)/i);
  const candidate = (problemPathMatch?.[1] ?? trimmed).trim().toLowerCase();
  if (!SLUG_PATTERN.test(candidate)) {
    throw new DomainError(
      'VALIDATION',
      'titleSlug must be a valid LeetCode problem slug or problem URL.'
    );
  }
  return candidate;
}

function sanitizeTags(rawTags: unknown): LeetCodeTagDto[] {
  if (!Array.isArray(rawTags)) {
    return [];
  }
  const seen = new Set<string>();
  const tags: LeetCodeTagDto[] = [];
  for (const tag of rawTags) {
    if (!tag || typeof tag !== 'object') {
      continue;
    }
    const name = typeof (tag as { name?: unknown }).name === 'string'
      ? (tag as { name: string }).name.trim()
      : '';
    const slug = typeof (tag as { slug?: unknown }).slug === 'string'
      ? (tag as { slug: string }).slug.trim().toLowerCase()
      : '';
    if (!name || !slug || seen.has(slug)) {
      continue;
    }
    seen.add(slug);
    tags.push({ name, slug });
  }
  return tags;
}

function inferTrackFromTags(tags: LeetCodeTagDto[]): LeetCodeTrack {
  return tags.some((tag) => tag.slug === 'database') ? 'SQL' : 'JS';
}

export class SyncLeetCodeCatalogUseCase {
  private activeSync: Promise<LeetCodeCatalogSyncResultDto> | null = null;

  constructor(
    private readonly repo: LeetCodeRepository,
    private readonly catalogPort: LeetCodeCatalogPort,
    private readonly staleThresholdMs = DEFAULT_CATALOG_STALE_MS,
    private readonly batchSize = SYNC_BATCH_SIZE
  ) {}

  async execute(force = false): Promise<LeetCodeCatalogSyncResultDto> {
    if (this.activeSync) {
      return this.activeSync;
    }
    this.activeSync = this.runSync(force).finally(() => {
      this.activeSync = null;
    });
    return this.activeSync;
  }

  private async runSync(force: boolean): Promise<LeetCodeCatalogSyncResultDto> {
    const initialStatus = await this.repo.getCatalogSyncStatus(this.staleThresholdMs);
    if (!force && initialStatus.catalogCount > 0 && !initialStatus.isStale) {
      return {
        synced: false,
        reason: 'fresh_cache',
        upsertedCount: 0,
        status: initialStatus
      };
    }

    const probe = await this.catalogPort.probeCatalog();
    const isIncomplete =
      probe.totalNum > 0 && initialStatus.catalogCount < Math.floor(probe.totalNum * 0.98);
    const hasChanges =
      force ||
      initialStatus.catalogCount === 0 ||
      isIncomplete ||
      probe.totalNum !== initialStatus.remoteTotal ||
      (probe.latestFrontendId !== null &&
        probe.latestFrontendId !== initialStatus.latestFrontendId);

    if (!hasChanges) {
      await this.repo.touchCatalogChecked(probe.totalNum, probe.latestFrontendId);
      const checkedStatus = await this.repo.getCatalogSyncStatus(this.staleThresholdMs);
      return {
        synced: false,
        reason: 'up_to_date',
        upsertedCount: 0,
        status: checkedStatus
      };
    }

    let skip = 0;
    let upsertedCount = 0;
    let effectiveTotal = probe.totalNum;
    let latestFrontendId = probe.latestFrontendId;

    while (skip === 0 || skip < Math.min(effectiveTotal, MAX_SYNC_ITEMS)) {
      const batch = await this.catalogPort.fetchCatalogBatch(skip, this.batchSize);
      if (batch.totalNum > 0) {
        effectiveTotal = batch.totalNum;
      }
      if (skip === 0 && batch.items[0]?.frontendQuestionId) {
        latestFrontendId = batch.items[0].frontendQuestionId;
      }
      if (batch.items.length === 0) {
        break;
      }
      upsertedCount += await this.repo.upsertCatalogBatch(batch.items);
      skip += batch.items.length;
    }

    await this.repo.finalizeCatalogSync(effectiveTotal, latestFrontendId);
    const updatedStatus = await this.repo.getCatalogSyncStatus(this.staleThresholdMs);

    return {
      synced: true,
      reason: force ? 'forced' : 'updated',
      upsertedCount,
      status: updatedStatus
    };
  }
}

export class SearchLeetCodeCatalogUseCase {
  constructor(
    private readonly repo: LeetCodeRepository,
    private readonly staleThresholdMs = DEFAULT_CATALOG_STALE_MS
  ) {}

  async execute(
    userId: string,
    rawFilters: {
      query?: string | undefined;
      difficulty?: string | undefined;
      track?: string | undefined;
      tag?: string | undefined;
      page?: string | undefined;
      limit?: string | undefined;
    }
  ): Promise<LeetCodeSearchResponseDto> {
    const filters: LeetCodeCatalogSearchFilters = {
      page: 1,
      limit: 25,
      staleThresholdMs: this.staleThresholdMs
    };

    const query = normalizeOptionalText(rawFilters.query);
    if (query) {
      filters.query = query;
    }

    const difficulty = normalizeOptionalText(rawFilters.difficulty)?.toUpperCase();
    if (difficulty && difficulty !== 'ALL') {
      if (!isValidEnumValue(LEETCODE_DIFFICULTIES, difficulty)) {
        throw new DomainError('VALIDATION', 'Invalid difficulty filter.');
      }
      filters.difficulty = difficulty;
    }

    const track = normalizeOptionalText(rawFilters.track)?.toUpperCase();
    if (track && track !== 'ALL') {
      if (!isValidEnumValue(LEETCODE_TRACKS, track)) {
        throw new DomainError('VALIDATION', 'Invalid track filter.');
      }
      filters.track = track;
    }

    const tag = normalizeOptionalText(rawFilters.tag)?.toLowerCase();
    if (tag) {
      filters.tag = tag;
    }

    if (rawFilters.page !== undefined) {
      const parsedPage = Number.parseInt(rawFilters.page, 10);
      if (!Number.isInteger(parsedPage) || parsedPage < 1) {
        throw new DomainError('VALIDATION', 'page must be a positive integer.');
      }
      filters.page = parsedPage;
    }

    if (rawFilters.limit !== undefined) {
      const parsedLimit = Number.parseInt(rawFilters.limit, 10);
      if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 100) {
        throw new DomainError('VALIDATION', 'limit must be between 1 and 100.');
      }
      filters.limit = parsedLimit;
    }

    return this.repo.searchCatalog(userId, filters);
  }
}

export class GetLeetCodeDashboardUseCase {
  constructor(
    private readonly repo: LeetCodeRepository,
    private readonly staleThresholdMs = DEFAULT_CATALOG_STALE_MS
  ) {}

  async execute(userId: string): Promise<LeetCodeDashboardDto> {
    return this.repo.getDashboard(userId, this.staleThresholdMs);
  }
}

export class ListLeetCodeBoardUseCase {
  constructor(private readonly repo: LeetCodeRepository) {}

  async execute(
    userId: string,
    rawFilters?: {
      query?: string | undefined;
      difficulty?: string | undefined;
      track?: string | undefined;
      status?: string | undefined;
      sort?: string | undefined;
    }
  ): Promise<LeetCodeQuestionDto[]> {
    const filters: LeetCodeBoardFilters = {};
    const query = normalizeOptionalText(rawFilters?.query);
    if (query) {
      filters.query = query;
    }

    const difficulty = normalizeOptionalText(rawFilters?.difficulty)?.toUpperCase();
    if (difficulty && difficulty !== 'ALL') {
      if (!isValidEnumValue(LEETCODE_DIFFICULTIES, difficulty)) {
        throw new DomainError('VALIDATION', 'Invalid difficulty filter.');
      }
      filters.difficulty = difficulty;
    }

    const track = normalizeOptionalText(rawFilters?.track)?.toUpperCase();
    if (track && track !== 'ALL') {
      if (!isValidEnumValue(LEETCODE_TRACKS, track)) {
        throw new DomainError('VALIDATION', 'Invalid track filter.');
      }
      filters.track = track;
    }

    const status = normalizeOptionalText(rawFilters?.status)?.toUpperCase();
    if (status && status !== 'ALL') {
      if (!isValidEnumValue(LEETCODE_STATUSES, status)) {
        throw new DomainError('VALIDATION', 'Invalid status filter.');
      }
      filters.status = status;
    }

    const sort = normalizeOptionalText(rawFilters?.sort);
    if (sort) {
      if (
        sort !== 'recent' &&
        sort !== 'solved' &&
        sort !== 'difficulty' &&
        sort !== 'title'
      ) {
        throw new DomainError('VALIDATION', 'Invalid sort filter.');
      }
      filters.sort = sort;
    }

    return this.repo.listBoard(userId, filters);
  }
}

export class SaveLeetCodeQuestionUseCase {
  constructor(private readonly repo: LeetCodeRepository) {}

  async execute(userId: string, input: SaveLeetCodeQuestionInput): Promise<LeetCodeQuestionDto> {
    const titleSlug = normalizeTitleSlug(input.titleSlug);
    const activeUnsolved = await this.repo.findActiveUnsolvedQuestion(userId);
    if (activeUnsolved && activeUnsolved.titleSlug.toLowerCase() !== titleSlug.toLowerCase()) {
      throw new DomainError(
        'CONFLICT',
        `Solve active question "${activeUnsolved.title}" before adding another question from Search.`
      );
    }

    const catalogEntry = await this.repo.findCatalogBySlug(titleSlug);

    let difficulty: LeetCodeDifficulty = catalogEntry?.difficulty ?? 'MEDIUM';
    if (input.difficulty !== undefined) {
      if (!isValidEnumValue(LEETCODE_DIFFICULTIES, input.difficulty)) {
        throw new DomainError('VALIDATION', 'Invalid difficulty value.');
      }
      difficulty = input.difficulty;
    }

    const topicTags =
      input.topicTags !== undefined
        ? sanitizeTags(input.topicTags)
        : (catalogEntry?.topicTags ?? []);

    let track: LeetCodeTrack = catalogEntry?.track ?? inferTrackFromTags(topicTags);
    if (input.track !== undefined) {
      if (!isValidEnumValue(LEETCODE_TRACKS, input.track)) {
        throw new DomainError('VALIDATION', 'Invalid track value.');
      }
      track = input.track;
    }

    const title = catalogEntry
      ? (normalizeOptionalText(input.title) ?? catalogEntry.title)
      : normalizeRequiredText(input.title, 'title');

    let status: LeetCodeStatus | undefined;
    if (input.status !== undefined) {
      if (!isValidEnumValue(LEETCODE_STATUSES, input.status)) {
        throw new DomainError('VALIDATION', 'Invalid status value.');
      }
      status = input.status;
    }

    if (input.setForToday !== undefined && typeof input.setForToday !== 'boolean') {
      throw new DomainError('VALIDATION', 'setForToday must be a boolean.');
    }

    const params: UpsertBoardQuestionParams = {
      frontendQuestionId:
        normalizeOptionalText(input.frontendQuestionId) ?? catalogEntry?.frontendQuestionId ?? null,
      title,
      titleSlug,
      difficulty,
      track,
      topicTags,
      acRate:
        typeof input.acRate === 'number' && Number.isFinite(input.acRate)
          ? Math.round(input.acRate * 100) / 100
          : (catalogEntry?.acRate ?? null),
      isPaidOnly:
        typeof input.isPaidOnly === 'boolean'
          ? input.isPaidOnly
          : (catalogEntry?.isPaidOnly ?? false),
      setForToday: input.setForToday !== undefined ? input.setForToday : true
    };

    if (status !== undefined) {
      params.status = status;
    }
    if (input.notes !== undefined) {
      params.notes = normalizeOptionalText(input.notes);
    }

    return this.repo.upsertBoardQuestion(userId, params);
  }
}

export class UpdateLeetCodeQuestionUseCase {
  constructor(private readonly repo: LeetCodeRepository) {}

  async execute(
    userId: string,
    questionId: string,
    input: UpdateLeetCodeQuestionInput
  ): Promise<LeetCodeQuestionDto> {
    const sanitized: UpdateLeetCodeQuestionInput = {};

    if (input.status !== undefined) {
      if (!isValidEnumValue(LEETCODE_STATUSES, input.status)) {
        throw new DomainError('VALIDATION', 'Invalid status value.');
      }
      sanitized.status = input.status;
    }

    if (input.track !== undefined) {
      if (!isValidEnumValue(LEETCODE_TRACKS, input.track)) {
        throw new DomainError('VALIDATION', 'Invalid track value.');
      }
      sanitized.track = input.track;
    }

    if (input.setForToday !== undefined) {
      if (typeof input.setForToday !== 'boolean') {
        throw new DomainError('VALIDATION', 'setForToday must be a boolean.');
      }
      sanitized.setForToday = input.setForToday;
    }

    if (input.notes !== undefined) {
      sanitized.notes = normalizeOptionalText(input.notes);
    }

    const updated = await this.repo.updateBoardQuestion(userId, questionId, sanitized);
    if (!updated) {
      throw new DomainError('NOT_FOUND', 'LeetCode question not found.');
    }
    return updated;
  }
}

export class DeleteLeetCodeQuestionUseCase {
  constructor(private readonly repo: LeetCodeRepository) {}

  async execute(userId: string, questionId: string): Promise<void> {
    const removed = await this.repo.deleteBoardQuestion(userId, questionId);
    if (!removed) {
      throw new DomainError('NOT_FOUND', 'LeetCode question not found.');
    }
  }
}

export class ImportSolvedLeetCodeQuestionsUseCase {
  constructor(private readonly repo: LeetCodeRepository) {}

  async execute(
    userId: string,
    input: ImportSolvedLeetCodeQuestionsInput
  ): Promise<ImportSolvedLeetCodeQuestionsResultDto> {
    if (!Array.isArray(input.items) || input.items.length === 0) {
      throw new DomainError('VALIDATION', 'At least one solved question item is required.');
    }
    if (input.items.length > MAX_IMPORT_BATCH_ITEMS) {
      throw new DomainError(
        'VALIDATION',
        `Import batch cannot exceed ${MAX_IMPORT_BATCH_ITEMS} items.`
      );
    }

    const deduped = new Map<string, ImportSolvedBatchItem>();
    for (const rawItem of input.items) {
      if (!rawItem || typeof rawItem !== 'object') {
        continue;
      }

      let titleSlug: string | null = null;
      if (typeof rawItem.titleSlug === 'string' && rawItem.titleSlug.trim().length > 0) {
        titleSlug = normalizeTitleSlug(rawItem.titleSlug);
      }

      let frontendQuestionId: string | null = null;
      if (
        typeof rawItem.frontendQuestionId === 'string' &&
        POSITIVE_ID_PATTERN.test(rawItem.frontendQuestionId.trim())
      ) {
        frontendQuestionId = rawItem.frontendQuestionId.trim();
      }

      if (!titleSlug && !frontendQuestionId) {
        continue;
      }

      const difficulty =
        rawItem.difficulty !== undefined && isValidEnumValue(LEETCODE_DIFFICULTIES, rawItem.difficulty)
          ? rawItem.difficulty
          : null;

      const track =
        rawItem.track !== undefined && isValidEnumValue(LEETCODE_TRACKS, rawItem.track)
          ? rawItem.track
          : null;

      const title = normalizeOptionalText(rawItem.title);
      const dedupeKey = titleSlug ? `slug:${titleSlug}` : `id:${frontendQuestionId ?? ''}`;
      if (!deduped.has(dedupeKey)) {
        deduped.set(dedupeKey, {
          titleSlug,
          frontendQuestionId,
          title,
          difficulty,
          track
        });
      }
    }

    const sanitized = Array.from(deduped.values());
    if (sanitized.length === 0) {
      throw new DomainError(
        'VALIDATION',
        'No valid problem slugs or question IDs were found in the import payload.'
      );
    }

    return this.repo.importSolvedQuestions(userId, sanitized);
  }
}
