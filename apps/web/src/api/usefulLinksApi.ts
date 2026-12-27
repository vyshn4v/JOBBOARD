import type {
  CreateUsefulLinkInput,
  UpdateUsefulLinkInput,
  UsefulLinkDto,
  UsefulLinkListResponseDto,
  UsefulLinkReadFilter,
  UsefulLinkSort
} from '../types/index.js';
import { apiRequest } from './client.js';

export interface UsefulLinkQueryParams {
  query?: string | undefined;
  readStatus?: UsefulLinkReadFilter | undefined;
  sort?: UsefulLinkSort | undefined;
  page?: number | undefined;
  limit?: number | undefined;
}

export function fetchUsefulLinks(
  params: UsefulLinkQueryParams,
  signal?: AbortSignal
): Promise<UsefulLinkListResponseDto> {
  const search = new URLSearchParams();
  if (params.query && params.query.trim().length > 0) {
    search.set('q', params.query.trim());
  }
  if (params.readStatus && params.readStatus !== 'ALL') {
    search.set('readStatus', params.readStatus);
  }
  if (params.sort) {
    search.set('sort', params.sort);
  }
  if (params.page) {
    search.set('page', String(params.page));
  }
  if (params.limit) {
    search.set('limit', String(params.limit));
  }
  const suffix = search.toString() ? `?${search.toString()}` : '';
  return apiRequest<UsefulLinkListResponseDto>(
    `/api/useful-links${suffix}`,
    signal ? { signal } : {}
  );
}

export function createUsefulLink(input: CreateUsefulLinkInput): Promise<UsefulLinkDto> {
  return apiRequest<UsefulLinkDto>('/api/useful-links', {
    method: 'POST',
    body: input
  });
}

export function updateUsefulLink(
  linkId: string,
  input: UpdateUsefulLinkInput
): Promise<UsefulLinkDto> {
  return apiRequest<UsefulLinkDto>(`/api/useful-links/${encodeURIComponent(linkId)}`, {
    method: 'PATCH',
    body: input
  });
}

export function deleteUsefulLink(linkId: string): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>(`/api/useful-links/${encodeURIComponent(linkId)}`, {
    method: 'DELETE'
  });
}
