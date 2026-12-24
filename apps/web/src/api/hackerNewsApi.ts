import type {
  HackerNewsEmailPreviewDto,
  HackerNewsFeedResponseDto,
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
