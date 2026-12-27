import type {
  CreateHrContactInput,
  HrContactDto,
  PaginatedResponseDto,
  UpdateHrContactInput
} from '../types/index.js';
import { apiRequest } from './client.js';

export interface HrQueryParams {
  companyId?: string;
  query?: string;
  archived?: boolean;
  page?: number;
  limit?: number;
}

function buildHrsQueryString(filters?: HrQueryParams): string {
  const params = new URLSearchParams();
  if (filters?.archived) {
    params.set('archived', 'true');
  }
  if (filters?.companyId && filters.companyId !== 'ALL') {
    params.set('companyId', filters.companyId);
  }
  if (filters?.query && filters.query.trim().length > 0) {
    params.set('q', filters.query.trim());
  }
  if (filters?.page) {
    params.set('page', String(filters.page));
  }
  if (filters?.limit) {
    params.set('limit', String(filters.limit));
  }
  return params.toString() ? `?${params.toString()}` : '';
}

export function fetchHrContacts(
  filters?: HrQueryParams,
  signal?: AbortSignal
): Promise<HrContactDto[]> {
  return apiRequest<HrContactDto[]>(
    `/api/hrs${buildHrsQueryString(filters)}`,
    signal ? { signal } : {}
  );
}

export function fetchHrContactsPage(
  filters: HrQueryParams & { page: number; limit: number },
  signal?: AbortSignal
): Promise<PaginatedResponseDto<HrContactDto>> {
  return apiRequest<PaginatedResponseDto<HrContactDto>>(
    `/api/hrs${buildHrsQueryString(filters)}`,
    signal ? { signal } : {}
  );
}

export function fetchHrContact(hrId: string, signal?: AbortSignal): Promise<HrContactDto> {
  return apiRequest<HrContactDto>(
    `/api/hrs/${encodeURIComponent(hrId)}`,
    signal ? { signal } : {}
  );
}

export function createHrContact(input: CreateHrContactInput): Promise<HrContactDto> {
  return apiRequest<HrContactDto>('/api/hrs', { method: 'POST', body: input });
}

export function updateHrContact(
  hrId: string,
  input: UpdateHrContactInput
): Promise<HrContactDto> {
  return apiRequest<HrContactDto>(`/api/hrs/${encodeURIComponent(hrId)}`, {
    method: 'PATCH',
    body: input
  });
}

export function setHrContactArchived(
  hrId: string,
  archived: boolean
): Promise<HrContactDto> {
  return apiRequest<HrContactDto>(
    `/api/hrs/${encodeURIComponent(hrId)}/archive`,
    {
      method: 'PATCH',
      body: { archived }
    }
  );
}
