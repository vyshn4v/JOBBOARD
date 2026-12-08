import type {
  LeetCodeDifficulty,
  LeetCodeTagDto,
  LeetCodeTrack
} from '@jobboard/shared';
import type {
  LeetCodeCatalogBatch,
  LeetCodeCatalogEntry,
  LeetCodeCatalogProbe
} from '../../domain/entities/LeetCodeQuestion.js';
import { DomainError } from '../../domain/errors/DomainError.js';
import type { LeetCodeCatalogPort } from '../../domain/services/LeetCodeCatalogPort.js';

const LEETCODE_GRAPHQL_ENDPOINT = 'https://leetcode.com/graphql/';
const REQUEST_TIMEOUT_MS = 15_000;

const QUESTION_LIST_QUERY = `
query problemsetQuestionList($categorySlug: String, $limit: Int, $skip: Int, $filters: QuestionListFilterInput) {
  problemsetQuestionList: questionList(
    categorySlug: $categorySlug
    limit: $limit
    skip: $skip
    filters: $filters
  ) {
    total: totalNum
    questions: data {
      acRate
      difficulty
      frontendQuestionId: questionFrontendId
      paidOnly: isPaidOnly
      title
      titleSlug
      topicTags {
        name
        slug
      }
    }
  }
}
`;

interface GraphqlTagPayload {
  name?: unknown;
  slug?: unknown;
}

interface GraphqlQuestionPayload {
  acRate?: unknown;
  difficulty?: unknown;
  frontendQuestionId?: unknown;
  paidOnly?: unknown;
  title?: unknown;
  titleSlug?: unknown;
  topicTags?: unknown;
}

interface GraphqlListResponse {
  data?: {
    problemsetQuestionList?: {
      total?: unknown;
      questions?: unknown;
    } | null;
  } | null;
  errors?: Array<{ message?: unknown }>;
}

function normalizeDifficulty(raw: unknown): LeetCodeDifficulty | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const upper = raw.trim().toUpperCase();
  if (upper === 'EASY' || upper === 'MEDIUM' || upper === 'HARD') {
    return upper;
  }
  return null;
}

function normalizeTags(raw: unknown): LeetCodeTagDto[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const tags: LeetCodeTagDto[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    const item = entry as GraphqlTagPayload;
    const name = typeof item?.name === 'string' ? item.name.trim() : '';
    const slug = typeof item?.slug === 'string' ? item.slug.trim().toLowerCase() : '';
    if (!name || !slug || seen.has(slug)) {
      continue;
    }
    seen.add(slug);
    tags.push({ name, slug });
  }
  return tags;
}

function normalizeTrack(tags: LeetCodeTagDto[]): LeetCodeTrack {
  return tags.some((tag) => tag.slug === 'database') ? 'SQL' : 'JS';
}

function mapCatalogQuestion(raw: unknown): LeetCodeCatalogEntry | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const item = raw as GraphqlQuestionPayload;
  const title = typeof item.title === 'string' ? item.title.trim() : '';
  const titleSlug = typeof item.titleSlug === 'string' ? item.titleSlug.trim().toLowerCase() : '';
  const frontendQuestionId =
    typeof item.frontendQuestionId === 'string'
      ? item.frontendQuestionId.trim()
      : typeof item.frontendQuestionId === 'number'
        ? String(item.frontendQuestionId)
        : '';
  const difficulty = normalizeDifficulty(item.difficulty);

  if (!title || !titleSlug || !difficulty) {
    return null;
  }

  const topicTags = normalizeTags(item.topicTags);
  const acRate =
    typeof item.acRate === 'number' && Number.isFinite(item.acRate)
      ? Math.round(item.acRate * 100) / 100
      : null;

  return {
    frontendQuestionId,
    title,
    titleSlug,
    difficulty,
    track: normalizeTrack(topicTags),
    topicTags,
    acRate,
    isPaidOnly: item.paidOnly === true
  };
}

export class LeetCodeGraphqlClient implements LeetCodeCatalogPort {
  constructor(private readonly fetchFn: typeof fetch = globalThis.fetch) {}

  private async queryQuestionList(skip: number, limit: number): Promise<LeetCodeCatalogBatch> {
    let response: Response;
    try {
      response = await this.fetchFn(LEETCODE_GRAPHQL_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Referer: 'https://leetcode.com',
          Origin: 'https://leetcode.com',
          'User-Agent': 'JOBBOARD-Tracker/1.0'
        },
        body: JSON.stringify({
          query: QUESTION_LIST_QUERY,
          variables: {
            categorySlug: '',
            skip,
            limit,
            filters: {}
          }
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
      });
    } catch {
      throw new DomainError('EXTERNAL_SERVICE', 'Unable to reach LeetCode GraphQL API.');
    }

    if (response.status === 403 || response.status === 429) {
      throw new DomainError(
        'EXTERNAL_SERVICE',
        'LeetCode temporarily limited or blocked the sync request. Cached questions remain searchable.'
      );
    }

    if (!response.ok) {
      throw new DomainError(
        'EXTERNAL_SERVICE',
        `LeetCode GraphQL API failed with status ${response.status}.`
      );
    }

    const payload = (await response.json().catch(() => null)) as GraphqlListResponse | null;
    const listData = payload?.data?.problemsetQuestionList;
    if (!listData || !Array.isArray(listData.questions)) {
      const errorDetail =
        typeof payload?.errors?.[0]?.message === 'string'
          ? payload.errors[0].message
          : 'Unexpected response from LeetCode GraphQL API.';
      throw new DomainError('EXTERNAL_SERVICE', errorDetail);
    }

    const totalNum =
      typeof listData.total === 'number' && Number.isFinite(listData.total) && listData.total >= 0
        ? Math.floor(listData.total)
        : 0;

    const items: LeetCodeCatalogEntry[] = [];
    for (const rawItem of listData.questions) {
      const mapped = mapCatalogQuestion(rawItem);
      if (mapped) {
        items.push(mapped);
      }
    }

    return {
      totalNum,
      items
    };
  }

  async probeCatalog(): Promise<LeetCodeCatalogProbe> {
    const batch = await this.queryQuestionList(0, 1);
    return {
      totalNum: batch.totalNum,
      latestFrontendId: batch.items[0]?.frontendQuestionId ?? null
    };
  }

  async fetchCatalogBatch(skip: number, limit: number): Promise<LeetCodeCatalogBatch> {
    return this.queryQuestionList(skip, limit);
  }
}
