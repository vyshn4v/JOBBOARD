import {
  buildHackerNewsItemUrl,
  HN_BASE_URL,
  sanitizeHttpUrl
} from '../../application/useCases/hackerNews/hackerNewsEmailTemplate.js';
import type {
  HackerNewsPageResult,
  ParsedHackerNewsStory
} from '../../domain/entities/HackerNews.js';
import { DomainError } from '../../domain/errors/DomainError.js';
import type { HackerNewsFeedPort } from '../../domain/services/HackerNewsFeedPort.js';

export const HN_FIREBASE_BASE_URL = 'https://hacker-news.firebaseio.com/v0';
export const HN_FIREBASE_NEW_STORIES_URL = `${HN_FIREBASE_BASE_URL}/newstories.json`;

const DEFAULT_PAGE_SIZE = 30;
const DEFAULT_CONCURRENCY = 8;
const FETCH_TIMEOUT_MS = 10_000;
const HN_ID_PATTERN = /^\d+$/;
const ALLOWED_ITEM_TYPES = new Set(['story', 'job', 'poll']);

interface FirebaseItemPayload {
  id?: unknown;
  type?: unknown;
  title?: unknown;
  url?: unknown;
  by?: unknown;
  time?: unknown;
  score?: unknown;
  descendants?: unknown;
  deleted?: unknown;
  dead?: unknown;
}

export interface HackerNewsFirebaseClientOptions {
  fetchFn?: typeof fetch | undefined;
  concurrency?: number | undefined;
  pageSize?: number | undefined;
  nowFn?: (() => Date) | undefined;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function formatRelativeAge(postedAt: Date | null, now: Date): string | null {
  if (!postedAt) {
    return null;
  }
  const diffMs = Math.max(0, now.getTime() - postedAt.getTime());
  if (diffMs < 60_000) {
    return 'just now';
  }
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 60) {
    return minutes === 1 ? '1 minute ago' : `${minutes} minutes ago`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return hours === 1 ? '1 hour ago' : `${hours} hours ago`;
  }
  const days = Math.floor(hours / 24);
  return days === 1 ? '1 day ago' : `${days} days ago`;
}

function extractDomain(rawUrl: string, safeUrl: string): string | null {
  if (rawUrl.trim().length === 0) {
    return null;
  }
  try {
    const parsed = new URL(safeUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (parsed.origin === HN_BASE_URL && parsed.pathname === '/item') {
      return null;
    }
    const hostname = parsed.hostname.toLowerCase().replace(/^www\./, '');
    return hostname.length > 0 ? hostname : null;
  } catch {
    return null;
  }
}

export function mapFirebaseItemToStory(
  rawItem: unknown,
  requestedId: string,
  rank: number,
  now: Date
): ParsedHackerNewsStory | null {
  if (rawItem === null) {
    return null;
  }
  if (!isPlainObject(rawItem)) {
    throw new DomainError('EXTERNAL_SERVICE', 'Hacker News returned an invalid item payload.');
  }
  const item = rawItem as FirebaseItemPayload;
  if (item.deleted === true || item.dead === true) {
    return null;
  }
  if (typeof item.type !== 'string' || !ALLOWED_ITEM_TYPES.has(item.type)) {
    return null;
  }
  const title = typeof item.title === 'string' ? item.title.replace(/\s+/g, ' ').trim() : '';
  if (title.length === 0) {
    return null;
  }
  const hnId =
    typeof item.id === 'number' && Number.isInteger(item.id) && item.id > 0
      ? String(item.id)
      : requestedId;
  if (!HN_ID_PATTERN.test(hnId)) {
    return null;
  }
  const fallbackUrl = buildHackerNewsItemUrl(hnId);
  const rawUrl = typeof item.url === 'string' ? item.url.trim() : '';
  const url = rawUrl.length > 0 ? sanitizeHttpUrl(rawUrl, fallbackUrl) : fallbackUrl;
  const domain = extractDomain(rawUrl, url);
  const points =
    typeof item.score === 'number' && Number.isFinite(item.score) && item.score >= 0
      ? Math.floor(item.score)
      : null;
  const author =
    typeof item.by === 'string' && item.by.trim().length > 0 ? item.by.trim() : null;
  const postedAt =
    typeof item.time === 'number' && Number.isFinite(item.time) && item.time > 0
      ? new Date(item.time * 1000)
      : null;
  const commentsCount =
    typeof item.descendants === 'number' &&
    Number.isFinite(item.descendants) &&
    item.descendants >= 0
      ? Math.floor(item.descendants)
      : null;

  return {
    hnId,
    rank,
    title,
    url,
    domain,
    points,
    author,
    postedAt,
    ageText: formatRelativeAge(postedAt, now),
    commentsCount
  };
}

function parseOffsetFromUrl(rawUrl: string | undefined): number {
  if (!rawUrl) {
    return 0;
  }
  try {
    const parsed = new URL(rawUrl);
    if (
      parsed.protocol !== 'https:' ||
      parsed.origin !== new URL(HN_FIREBASE_BASE_URL).origin ||
      parsed.pathname !== '/v0/newstories.json'
    ) {
      throw new DomainError('VALIDATION', 'Invalid Hacker News Firebase pagination URL.');
    }
    const rawOffset = parsed.searchParams.get('offset');
    if (!rawOffset) {
      return 0;
    }
    const offset = Number.parseInt(rawOffset, 10);
    return Number.isInteger(offset) && offset >= 0 ? offset : 0;
  } catch (error) {
    if (error instanceof DomainError) {
      throw error;
    }
    throw new DomainError('VALIDATION', 'Invalid Hacker News Firebase pagination URL.');
  }
}

export class HackerNewsFirebaseClient implements HackerNewsFeedPort {
  private readonly fetchFn: typeof fetch;
  private readonly concurrency: number;
  private readonly pageSize: number;
  private readonly nowFn: () => Date;

  constructor(options: HackerNewsFirebaseClientOptions = {}) {
    this.fetchFn = options.fetchFn ?? globalThis.fetch;
    this.concurrency = Math.max(1, Math.min(options.concurrency ?? DEFAULT_CONCURRENCY, 16));
    this.pageSize = Math.max(1, Math.min(options.pageSize ?? DEFAULT_PAGE_SIZE, 100));
    this.nowFn = options.nowFn ?? (() => new Date());
  }

  async fetchNewestIds(): Promise<string[]> {
    const payload = await this.fetchJson(HN_FIREBASE_NEW_STORIES_URL);
    if (!Array.isArray(payload)) {
      throw new DomainError('EXTERNAL_SERVICE', 'Hacker News returned an invalid newest IDs list.');
    }
    const seen = new Set<string>();
    const ids: string[] = [];
    for (const rawId of payload) {
      if (typeof rawId !== 'number' || !Number.isInteger(rawId) || rawId <= 0) {
        continue;
      }
      const id = String(rawId);
      if (seen.has(id)) {
        continue;
      }
      seen.add(id);
      ids.push(id);
    }
    return ids;
  }

  async fetchStoriesByIds(ids: string[], startRank: number = 1): Promise<ParsedHackerNewsStory[]> {
    if (ids.length === 0) {
      return [];
    }
    for (const id of ids) {
      if (!HN_ID_PATTERN.test(id)) {
        throw new DomainError('VALIDATION', 'Invalid Hacker News story ID.');
      }
    }

    const now = this.nowFn();
    const results = new Array<ParsedHackerNewsStory | null>(ids.length).fill(null);
    let cursor = 0;

    const runWorker = async (): Promise<void> => {
      while (cursor < ids.length) {
        const index = cursor;
        cursor += 1;
        const id = ids[index];
        if (!id) {
          continue;
        }
        const rawItem = await this.fetchJson(`${HN_FIREBASE_BASE_URL}/item/${encodeURIComponent(id)}.json`);
        results[index] = mapFirebaseItemToStory(rawItem, id, startRank + index, now);
      }
    };

    const workerCount = Math.min(this.concurrency, ids.length);
    await Promise.all(Array.from({ length: workerCount }, () => runWorker()));

    return results.filter((story): story is ParsedHackerNewsStory => story !== null);
  }

  async fetchFrontPage(): Promise<ParsedHackerNewsStory[]> {
    const page = await this.fetchNewestPage(HN_FIREBASE_NEW_STORIES_URL);
    return page.stories;
  }

  async fetchNewestPage(url: string = HN_FIREBASE_NEW_STORIES_URL): Promise<HackerNewsPageResult> {
    const offset = parseOffsetFromUrl(url);
    const ids = await this.fetchNewestIds();
    const slice = ids.slice(offset, offset + this.pageSize);
    const stories = await this.fetchStoriesByIds(slice, offset + 1);
    const nextOffset = offset + slice.length;
    const nextPageUrl =
      slice.length > 0 && nextOffset < ids.length
        ? `${HN_FIREBASE_NEW_STORIES_URL}?offset=${nextOffset}`
        : null;

    return {
      stories,
      nextPageUrl
    };
  }

  private async fetchJson(url: string): Promise<unknown> {
    let response: Response;
    try {
      response = await this.fetchFn(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': 'JOBBOARD-Digest/1.0'
        },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
      });
    } catch {
      throw new DomainError('EXTERNAL_SERVICE', 'Unable to reach Hacker News.');
    }

    if (!response.ok) {
      throw new DomainError(
        'EXTERNAL_SERVICE',
        `Hacker News returned HTTP ${response.status}.`
      );
    }

    try {
      return await response.json();
    } catch {
      throw new DomainError('EXTERNAL_SERVICE', 'Hacker News returned invalid JSON.');
    }
  }
}
