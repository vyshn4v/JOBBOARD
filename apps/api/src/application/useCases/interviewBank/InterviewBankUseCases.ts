import {
  INTERVIEW_BANK_SORTS,
  INTERVIEW_DIFFICULTIES,
  INTERVIEW_SOLUTION_FILTERS,
  INTERVIEW_TAG_MATCH_MODES,
  MAX_INTERVIEW_TAG_LENGTH,
  MAX_INTERVIEW_TAGS_PER_QUESTION,
  normalizeInterviewTag,
  parseInterviewTagSlugsQuery,
  type CreateInterviewQuestionInput,
  type GenerateInterviewSolutionInput,
  type GenerateInterviewSolutionResultDto,
  type InterviewAiStatusDto,
  type InterviewBankSort,
  type InterviewDifficulty,
  type InterviewQuestionDto,
  type InterviewQuestionListResponseDto,
  type InterviewSolutionFilter,
  type InterviewTagDto,
  type InterviewTagMatchMode,
  type InterviewTagOptionDto,
  type UpdateInterviewQuestionInput
} from '@jobboard/shared';
import { DomainError } from '../../../domain/errors/DomainError.js';
import type {
  InterviewQuestionListFilters,
  InterviewQuestionRepository,
  UpdateInterviewQuestionParams
} from '../../../domain/repositories/InterviewQuestionRepository.js';
import type { CachePort } from '../../../domain/services/CachePort.js';
import type {
  InterviewAiPort,
  InterviewAiStreamCallbacks
} from '../../../domain/services/InterviewAiPort.js';
import {
  CACHE_TTLS,
  cacheKeys,
  cacheScopes,
  getOrSetCache,
  invalidateCacheScopes
} from '../../cache/cacheKeys.js';
import {
  normalizeOptionalText,
  normalizeRequiredText
} from '../../validation/inputValidators.js';

const MAX_QUESTION_TITLE_LENGTH = 500;
const MAX_PROMPT_DETAILS_LENGTH = 4000;
const MAX_SOLUTION_LENGTH = 50_000;
const MAX_INSTRUCTION_LENGTH = 1000;
const MAX_MODEL_NAME_LENGTH = 160;

function isEnumValue<T extends string>(allowed: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value);
}

function validateTitle(rawTitle: unknown): string {
  const title = normalizeRequiredText(rawTitle, 'title');
  if (title.length > MAX_QUESTION_TITLE_LENGTH) {
    throw new DomainError(
      'VALIDATION',
      `title must be at most ${MAX_QUESTION_TITLE_LENGTH} characters.`
    );
  }
  return title;
}

function validatePromptDetails(rawDetails: unknown): string | null {
  const details = normalizeOptionalText(rawDetails);
  if (details && details.length > MAX_PROMPT_DETAILS_LENGTH) {
    throw new DomainError(
      'VALIDATION',
      `promptDetails must be at most ${MAX_PROMPT_DETAILS_LENGTH} characters.`
    );
  }
  return details;
}

function validateDifficulty(rawDifficulty: unknown): InterviewDifficulty | null {
  if (rawDifficulty === undefined || rawDifficulty === null || rawDifficulty === '') {
    return null;
  }
  if (typeof rawDifficulty !== 'string') {
    throw new DomainError('VALIDATION', 'Invalid difficulty value.');
  }
  const normalized = rawDifficulty.trim().toUpperCase();
  if (!isEnumValue(INTERVIEW_DIFFICULTIES, normalized)) {
    throw new DomainError('VALIDATION', 'difficulty must be EASY, MEDIUM, or HARD.');
  }
  return normalized;
}

function validateTags(rawTags: unknown): InterviewTagDto[] {
  if (!Array.isArray(rawTags)) {
    throw new DomainError('VALIDATION', 'tags must be an array of strings.');
  }

  const seen = new Set<string>();
  const tags: InterviewTagDto[] = [];

  for (const rawEntry of rawTags) {
    if (typeof rawEntry !== 'string') {
      throw new DomainError('VALIDATION', 'Each tag must be a string.');
    }
    const parts = rawEntry.split(',');
    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed.length === 0) {
        continue;
      }
      if (trimmed.length > MAX_INTERVIEW_TAG_LENGTH) {
        throw new DomainError(
          'VALIDATION',
          `Each tag must be at most ${MAX_INTERVIEW_TAG_LENGTH} characters.`
        );
      }
      const normalized = normalizeInterviewTag(trimmed);
      if (!normalized) {
        throw new DomainError(
          'VALIDATION',
          `Tag "${trimmed}" must include letters or numbers.`
        );
      }
      if (!seen.has(normalized.slug)) {
        seen.add(normalized.slug);
        tags.push(normalized);
        if (tags.length > MAX_INTERVIEW_TAGS_PER_QUESTION) {
          throw new DomainError(
            'VALIDATION',
            `A question can have at most ${MAX_INTERVIEW_TAGS_PER_QUESTION} tags.`
          );
        }
      }
    }
  }

  return tags;
}

function validateManualSolution(rawSolution: unknown): string | null {
  const solution = normalizeOptionalText(rawSolution);
  if (solution && solution.length > MAX_SOLUTION_LENGTH) {
    throw new DomainError(
      'VALIDATION',
      `solutionMarkdown must be at most ${MAX_SOLUTION_LENGTH} characters.`
    );
  }
  return solution;
}

export class ListInterviewQuestionsUseCase {
  constructor(
    private readonly repo: InterviewQuestionRepository,
    private readonly cache?: CachePort
  ) {}

  async execute(
    userId: string,
    rawFilters?: {
      query?: string | undefined;
      tags?: string | undefined;
      tagMode?: string | undefined;
      solution?: string | undefined;
      difficulty?: string | undefined;
      sort?: string | undefined;
    }
  ): Promise<InterviewQuestionListResponseDto> {
    const filters: InterviewQuestionListFilters = {};

    const query = normalizeOptionalText(rawFilters?.query);
    if (query) {
      filters.query = query;
    }

    const tags = parseInterviewTagSlugsQuery(rawFilters?.tags);
    if (tags.length > 0) {
      filters.tags = tags;
    }

    const tagMode = normalizeOptionalText(rawFilters?.tagMode)?.toLowerCase();
    if (tagMode) {
      if (!isEnumValue(INTERVIEW_TAG_MATCH_MODES, tagMode)) {
        throw new DomainError('VALIDATION', 'tagMode must be any or all.');
      }
      filters.tagMode = tagMode as InterviewTagMatchMode;
    }

    const solution = normalizeOptionalText(rawFilters?.solution)?.toUpperCase();
    if (solution && solution !== 'ALL') {
      if (!isEnumValue(INTERVIEW_SOLUTION_FILTERS, solution)) {
        throw new DomainError('VALIDATION', 'Invalid solution filter.');
      }
      filters.solution = solution as InterviewSolutionFilter;
    }

    const difficulty = normalizeOptionalText(rawFilters?.difficulty)?.toUpperCase();
    if (difficulty && difficulty !== 'ALL') {
      if (!isEnumValue(INTERVIEW_DIFFICULTIES, difficulty)) {
        throw new DomainError('VALIDATION', 'Invalid difficulty filter.');
      }
      filters.difficulty = difficulty as InterviewDifficulty;
    }

    const sort = normalizeOptionalText(rawFilters?.sort)?.toLowerCase();
    if (sort) {
      if (!isEnumValue(INTERVIEW_BANK_SORTS, sort)) {
        throw new DomainError('VALIDATION', 'Invalid sort filter.');
      }
      filters.sort = sort as InterviewBankSort;
    }

    return getOrSetCache(
      this.cache,
      cacheKeys.interviewList(userId, {
        query: filters.query?.toLowerCase(),
        tags: filters.tags ? [...filters.tags].sort().join(',') : undefined,
        tagMode: filters.tagMode,
        solution: filters.solution,
        difficulty: filters.difficulty,
        sort: filters.sort
      }),
      {
        ttlSeconds: CACHE_TTLS.workspace,
        scopes: [cacheScopes.interview(userId)]
      },
      () => this.repo.listByUser(userId, filters)
    );
  }
}

export class ListInterviewTagsUseCase {
  constructor(
    private readonly repo: InterviewQuestionRepository,
    private readonly cache?: CachePort
  ) {}

  async execute(userId: string): Promise<InterviewTagOptionDto[]> {
    return getOrSetCache(
      this.cache,
      cacheKeys.interviewTags(userId),
      {
        ttlSeconds: CACHE_TTLS.workspace,
        scopes: [cacheScopes.interview(userId)]
      },
      () => this.repo.listTagsByUser(userId)
    );
  }
}

export class GetInterviewQuestionUseCase {
  constructor(private readonly repo: InterviewQuestionRepository) {}

  async execute(userId: string, questionId: string): Promise<InterviewQuestionDto> {
    const question = await this.repo.findById(userId, questionId);
    if (!question) {
      throw new DomainError('NOT_FOUND', 'Interview question not found.');
    }
    return question;
  }
}

export class CreateInterviewQuestionUseCase {
  constructor(
    private readonly repo: InterviewQuestionRepository,
    private readonly cache?: CachePort
  ) {}

  async execute(
    userId: string,
    input: CreateInterviewQuestionInput
  ): Promise<InterviewQuestionDto> {
    const title = validateTitle(input.title);
    const promptDetails = validatePromptDetails(input.promptDetails);
    const difficulty = validateDifficulty(input.difficulty);
    const tags = validateTags(input.tags ?? []);

    const created = await this.repo.create(userId, {
      title,
      promptDetails,
      difficulty,
      tags
    });
    await invalidateCacheScopes(this.cache, [cacheScopes.interview(userId)]);
    return created;
  }
}

export class UpdateInterviewQuestionUseCase {
  constructor(
    private readonly repo: InterviewQuestionRepository,
    private readonly cache?: CachePort
  ) {}

  async execute(
    userId: string,
    questionId: string,
    input: UpdateInterviewQuestionInput
  ): Promise<InterviewQuestionDto> {
    const params: UpdateInterviewQuestionParams = {};

    if (input.title !== undefined) {
      params.title = validateTitle(input.title);
    }
    if (input.promptDetails !== undefined) {
      params.promptDetails = validatePromptDetails(input.promptDetails);
    }
    if (input.difficulty !== undefined) {
      params.difficulty = validateDifficulty(input.difficulty);
    }
    if (input.tags !== undefined) {
      params.tags = validateTags(input.tags);
    }
    if (input.solutionMarkdown !== undefined) {
      params.solutionMarkdown = validateManualSolution(input.solutionMarkdown);
    }

    const updated = await this.repo.update(userId, questionId, params);
    if (!updated) {
      throw new DomainError('NOT_FOUND', 'Interview question not found.');
    }
    await invalidateCacheScopes(this.cache, [cacheScopes.interview(userId)]);
    return updated;
  }
}

export class DeleteInterviewQuestionUseCase {
  constructor(
    private readonly repo: InterviewQuestionRepository,
    private readonly cache?: CachePort
  ) {}

  async execute(userId: string, questionId: string): Promise<void> {
    const removed = await this.repo.delete(userId, questionId);
    if (!removed) {
      throw new DomainError('NOT_FOUND', 'Interview question not found.');
    }
    await invalidateCacheScopes(this.cache, [cacheScopes.interview(userId)]);
  }
}

export class GetInterviewAiStatusUseCase {
  constructor(private readonly aiPort: InterviewAiPort) {}

  async execute(signal?: AbortSignal): Promise<InterviewAiStatusDto> {
    return this.aiPort.getStatus(signal);
  }
}

export class GenerateInterviewSolutionUseCase {
  constructor(
    private readonly repo: InterviewQuestionRepository,
    private readonly aiPort: InterviewAiPort,
    private readonly cache?: CachePort
  ) {}

  async execute(
    userId: string,
    questionId: string,
    input: GenerateInterviewSolutionInput = {},
    callbacks?: InterviewAiStreamCallbacks
  ): Promise<GenerateInterviewSolutionResultDto> {
    if (input.force !== undefined && typeof input.force !== 'boolean') {
      throw new DomainError('VALIDATION', 'force must be a boolean.');
    }

    const customInstruction = normalizeOptionalText(input.customInstruction);
    if (customInstruction && customInstruction.length > MAX_INSTRUCTION_LENGTH) {
      throw new DomainError(
        'VALIDATION',
        `customInstruction must be at most ${MAX_INSTRUCTION_LENGTH} characters.`
      );
    }

    const model = normalizeOptionalText(input.model);
    if (model && model.length > MAX_MODEL_NAME_LENGTH) {
      throw new DomainError(
        'VALIDATION',
        `model must be at most ${MAX_MODEL_NAME_LENGTH} characters.`
      );
    }

    const existing = await this.repo.findById(userId, questionId);
    if (!existing) {
      throw new DomainError('NOT_FOUND', 'Interview question not found.');
    }

    const force = input.force === true;
    if (!force && existing.solutionMarkdown && existing.solutionMarkdown.trim().length > 0) {
      return {
        cached: true,
        question: existing
      };
    }

    callbacks?.onGenerationStart?.();

    const generated = await this.aiPort.generateSolution(
      {
        title: existing.title,
        promptDetails: existing.promptDetails,
        difficulty: existing.difficulty,
        tags: existing.tags,
        customInstruction,
        model
      },
      callbacks
    );

    const markdown = generated.markdown.trim();
    if (markdown.length === 0) {
      throw new DomainError('EXTERNAL_SERVICE', 'AI provider returned an empty solution.');
    }

    const saved = await this.repo.saveSolution(userId, questionId, {
      solutionMarkdown: markdown,
      provider: generated.provider,
      model: generated.model
    });
    if (!saved) {
      throw new DomainError('NOT_FOUND', 'Interview question not found.');
    }
    await invalidateCacheScopes(this.cache, [cacheScopes.interview(userId)]);

    return {
      cached: false,
      question: saved
    };
  }
}
