import type {
  CreateHrContactInput,
  HrContactDto,
  UpdateHrContactInput
} from '../types/index.js';
import { apiRequest } from './client.js';

export function fetchHrContacts(
  filters?: { companyId?: string; query?: string; archived?: boolean },
  signal?: AbortSignal
): Promise<HrContactDto[]> {
  const params = new URLSearchParams();
  if (filters?.archived) {
    params.set('archived', 'true');
  }
  if (filters?.companyId) {
    params.set('companyId', filters.companyId);
  }
  if (filters?.query && filters.query.trim().length > 0) {
    params.set('q', filters.query.trim());
  }
  const suffix = params.toString() ? `?${params.toString()}` : '';
  return apiRequest<HrContactDto[]>(`/api/hrs${suffix}`, signal ? { signal } : {});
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
