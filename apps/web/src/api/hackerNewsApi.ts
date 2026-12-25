import type {
  HackerNewsEmailPreviewDto,
  HackerNewsFeedResponseDto,
  HackerNewsReadUpdateResultDto,
  HackerNewsSendDigestResultDto,
  HackerNewsSyncResultDto
} from '../types/index.js';
import { apiRequest } from './client.js';

export function fetchHackerNewsFeed(
  signal?: AbortSignal
): Promise<HackerNewsFeedResponseDto> {
  return apiRequest<HackerNewsFeedResponseDto>(
    '/api/hacker-news',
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
