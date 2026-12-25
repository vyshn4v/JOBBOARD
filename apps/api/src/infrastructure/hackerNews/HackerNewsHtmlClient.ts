import {
  buildHackerNewsItemUrl,
  HN_BASE_URL,
  HN_NEWEST_URL,
  sanitizeHttpUrl
} from '../../application/useCases/hackerNews/hackerNewsEmailTemplate.js';
import type {
  HackerNewsPageResult,
  ParsedHackerNewsStory
} from '../../domain/entities/HackerNews.js';
import { DomainError } from '../../domain/errors/DomainError.js';
import type { HackerNewsFeedPort } from '../../domain/services/HackerNewsFeedPort.js';

const NAMED_HTML_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' '
};

export function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (match, entity: string) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const codePoint = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(codePoint) ? String.fromCodePoint(codePoint) : match;
    }
    if (entity.startsWith('#')) {
      const codePoint = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(codePoint) ? String.fromCodePoint(codePoint) : match;
    }
    return NAMED_HTML_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

function stripTags(input: string): string {
  return decodeHtmlEntities(input.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
}

function resolveStoryUrl(rawHref: string, hnId: string): string {
  const decodedHref = decodeHtmlEntities(rawHref).trim();
  const fallbackUrl = buildHackerNewsItemUrl(hnId);
  if (decodedHref.length === 0) {
    return fallbackUrl;
  }
  try {
    const resolved = new URL(decodedHref, `${HN_BASE_URL}/`).toString();
    return sanitizeHttpUrl(resolved, fallbackUrl);
  } catch {
    return fallbackUrl;
  }
}

function parsePostedAt(rawTitleAttr: string | undefined): Date | null {
  if (!rawTitleAttr) {
    return null;
  }
  const isoCandidate = rawTitleAttr.trim().split(/\s+/)[0];
  if (!isoCandidate) {
    return null;
  }
  const normalized = /[zZ]|[+-]\d{2}:\d{2}$/.test(isoCandidate)
    ? isoCandidate
    : `${isoCandidate}Z`;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function parseCommentsCount(subtextHtml: string, hnId: string): number | null {
  const escapedId = hnId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const linkPattern = new RegExp(
    `<a[^>]+href="item\\?id=${escapedId}"[^>]*>([^<]+)</a>`,
    'gi'
  );
  let lastMatchedLabel: string | null = null;
  let match: RegExpExecArray | null;
  while ((match = linkPattern.exec(subtextHtml)) !== null) {
    const label = decodeHtmlEntities(match[1] ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
    if (label === 'discuss' || label.includes('comment')) {
      lastMatchedLabel = label;
    }
  }
  if (!lastMatchedLabel) {
    return null;
  }
  if (lastMatchedLabel === 'discuss') {
    return 0;
  }
  const countMatch = lastMatchedLabel.match(/(\d+)/);
  if (!countMatch?.[1]) {
    return null;
  }
  const count = Number.parseInt(countMatch[1], 10);
  return Number.isNaN(count) ? null : count;
}

export function parseHackerNewsFrontPageHtml(html: string): ParsedHackerNewsStory[] {
  const rowPattern =
    /<tr\b[^>]*class="[^"]*\bathing\b[^"]*"[^>]*id="(\d+)"[^>]*>([\s\S]*?)<\/tr>\s*<tr><td[^>]*colspan="2"[^>]*><\/td><td[^>]*class="subtext"[^>]*>([\s\S]*?)<\/td><\/tr>/gi;

  const stories: ParsedHackerNewsStory[] = [];
  const seenIds = new Set<string>();
  let match: RegExpExecArray | null;

  while ((match = rowPattern.exec(html)) !== null) {
    const hnId = match[1];
    const titleRowHtml = match[2] ?? '';
    const subtextHtml = match[3] ?? '';

    if (!hnId || seenIds.has(hnId)) {
      continue;
    }

    const titleAnchorMatch = titleRowHtml.match(
      /<span[^>]*class="titleline"[^>]*>\s*<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i
    );
    if (!titleAnchorMatch?.[1] || !titleAnchorMatch[2]) {
      continue;
    }

    const rankMatch = titleRowHtml.match(/<span[^>]*class="rank"[^>]*>\s*(\d+)\.\s*<\/span>/i);
    const parsedRank = rankMatch?.[1] ? Number.parseInt(rankMatch[1], 10) : stories.length + 1;
    const rank = Number.isNaN(parsedRank) ? stories.length + 1 : parsedRank;

    const title = stripTags(titleAnchorMatch[2]);
    if (title.length === 0) {
      continue;
    }

    const url = resolveStoryUrl(titleAnchorMatch[1], hnId);
    const domainMatch = titleRowHtml.match(/<span[^>]*class="sitestr"[^>]*>([^<]+)<\/span>/i);
    const domain = domainMatch?.[1] ? stripTags(domainMatch[1]) : null;

    const scoreMatch = subtextHtml.match(/<span[^>]*class="score"[^>]*>\s*(\d+)\s+points?\s*<\/span>/i);
    const points = scoreMatch?.[1] ? Number.parseInt(scoreMatch[1], 10) : null;

    const authorMatch = subtextHtml.match(/<a[^>]*class="hnuser"[^>]*>([^<]+)<\/a>/i)
      ?? subtextHtml.match(/href="user\?id=[^"]*"[^>]*>([^<]+)<\/a>/i);
    const author = authorMatch?.[1] ? stripTags(authorMatch[1]) : null;

    const ageMatch = subtextHtml.match(
      /<span[^>]*class="age"[^>]*title="([^"]*)"[^>]*>\s*<a[^>]*>([^<]+)<\/a>/i
    );
    const postedAt = parsePostedAt(ageMatch?.[1]);
    const ageText = ageMatch?.[2] ? stripTags(ageMatch[2]) : null;

    const commentsCount = parseCommentsCount(subtextHtml, hnId);

    seenIds.add(hnId);
    stories.push({
      hnId,
      rank,
      title,
      url,
      domain: domain && domain.length > 0 ? domain : null,
      points: points !== null && !Number.isNaN(points) ? points : null,
      author: author && author.length > 0 ? author : null,
      postedAt,
      ageText: ageText && ageText.length > 0 ? ageText : null,
      commentsCount
    });
  }

  return stories;
}

export function parseHackerNewsNextPageUrl(html: string): string | null {
  const anchorPattern = /<a\b([^>]*\bclass=(?:"[^"]*\bmorelink\b[^"]*"|'[^']*\bmorelink\b[^']*')[^>]*)>/gi;
  let match: RegExpExecArray | null;
  while ((match = anchorPattern.exec(html)) !== null) {
    const attrs = match[1] ?? '';
    const hrefMatch = attrs.match(/\bhref=(?:"([^"]+)"|'([^']+)')/i);
    const rawHref = hrefMatch?.[1] ?? hrefMatch?.[2];
    if (!rawHref) {
      continue;
    }
    const decodedHref = decodeHtmlEntities(rawHref).trim();
    try {
      const resolved = new URL(decodedHref, `${HN_BASE_URL}/`);
      if (
        resolved.protocol === 'https:' &&
        resolved.origin === HN_BASE_URL &&
        resolved.pathname === '/newest' &&
        resolved.searchParams.has('next')
      ) {
        return resolved.toString();
      }
    } catch {
      continue;
    }
  }
  return null;
}

function validateNewestPageUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (
      parsed.protocol === 'https:' &&
      parsed.origin === HN_BASE_URL &&
      parsed.pathname === '/newest'
    ) {
      return parsed.toString();
    }
  } catch {
    throw new DomainError('VALIDATION', 'Invalid Hacker News pagination URL.');
  }
  throw new DomainError('VALIDATION', 'Invalid Hacker News pagination URL.');
}

export class HackerNewsHtmlClient implements HackerNewsFeedPort {
  constructor(private readonly fetchFn: typeof fetch = globalThis.fetch) {}

  async fetchFrontPage(): Promise<ParsedHackerNewsStory[]> {
    const page = await this.fetchNewestPage(HN_NEWEST_URL);
    return page.stories;
  }

  async fetchNewestPage(url: string = HN_NEWEST_URL): Promise<HackerNewsPageResult> {
    const targetUrl = validateNewestPageUrl(url);
    let response: Response;
    try {
      response = await this.fetchFn(targetUrl, {
        method: 'GET',
        headers: {
          Accept: 'text/html,application/xhtml+xml',
          'User-Agent': 'JOBBOARD-Digest/1.0'
        },
        signal: AbortSignal.timeout(10_000)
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

    const html = await response.text();
    return {
      stories: parseHackerNewsFrontPageHtml(html),
      nextPageUrl: parseHackerNewsNextPageUrl(html)
    };
  }
}
