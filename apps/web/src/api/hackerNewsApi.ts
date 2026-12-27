import type {
  HackerNewsEmailPreviewDto,
  HackerNewsFeedResponseDto,
  HackerNewsReadUpdateResultDto,
  HackerNewsSendDigestResultDto,
  HackerNewsSyncResultDto
} from '../types/index.js';
import { apiRequest } from './client.js';

export interface HackerNewsFeedQueryParams {
  query?: string;
  digest?: 'ALL' | 'UNREAD' | 'READ' | 'NEW' | 'EMAILED';
  sort?: 'rank' | 'points' | 'comments';
  page?: number;
  limit?: number;
}

export function fetchHackerNewsFeed(
  filters?: HackerNewsFeedQueryParams,
  signal?: AbortSignal
): Promise<HackerNewsFeedResponseDto> {
  const params = new URLSearchParams();
  if (filters?.query && filters.query.trim().length > 0) {
    params.set('q', filters.query.trim());
  }
  if (filters?.digest && filters.digest !== 'ALL') {
    params.set('digest', filters.digest);
  }
  if (filters?.sort) {
    params.set('sort', filters.sort);
  }
  if (filters?.page) {
    params.set('page', String(filters.page));
  }
  if (filters?.limit) {
    params.set('limit', String(filters.limit));
  }
  const suffix = params.toString() ? `?${params.toString()}` : '';
  return apiRequest<HackerNewsFeedResponseDto>(
    `/api/hacker-news${suffix}`,
    signal ? { signal } : {}
  );
}

export function syncHackerNewsFeed(): Promise<HackerNewsSyncResultDto> {
  return apiRequest<HackerNewsSyncResultDto>('/api/hacker-news/sync', {
    method: 'POST'
  });
}

export function fetchHackerNewsEmailPreview(
  scope?: 'new' | 'frontPage',
  signal?: AbortSignal
): Promise<HackerNewsEmailPreviewDto> {
  const query = scope ? `?scope=${encodeURIComponent(scope)}` : '';
  return apiRequest<HackerNewsEmailPreviewDto>(
    `/api/hacker-news/email-preview${query}`,
    signal ? { signal } : {}
  );
}

export function sendHackerNewsDigest(options?: {
  force?: boolean;
}): Promise<HackerNewsSendDigestResultDto> {
  return apiRequest<HackerNewsSendDigestResultDto>('/api/hacker-news/send-digest', {
    method: 'POST',
    body: { force: options?.force === true }
  });
}

export function markHackerNewsRead(input: {
  hnIds?: string[];
  markAll?: boolean;
}): Promise<HackerNewsReadUpdateResultDto> {
  return apiRequest<HackerNewsReadUpdateResultDto>('/api/hacker-news/read', {
    method: 'POST',
    body: input
  });
}

export function markHackerNewsUnread(
  hnId: string
): Promise<HackerNewsReadUpdateResultDto> {
  return apiRequest<HackerNewsReadUpdateResultDto>(
    `/api/hacker-news/${encodeURIComponent(hnId)}/unread`,
    {
      method: 'POST'
    }
  );
}
