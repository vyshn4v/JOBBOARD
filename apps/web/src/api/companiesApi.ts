import type {
  CompanyDto,
  CompanyWebsiteDto,
  CreateCompanyInput,
  CreateWebsiteInput,
  UpdateCompanyInput
} from '../types/index.js';
import { apiRequest } from './client.js';

export function fetchCompanies(
  filters?: { query?: string; archived?: boolean },
  signal?: AbortSignal
): Promise<CompanyDto[]> {
  const params = new URLSearchParams();
  if (filters?.archived) {
    params.set('archived', 'true');
  }
  if (filters?.query && filters.query.trim().length > 0) {
    params.set('q', filters.query.trim());
  }
  const suffix = params.toString() ? `?${params.toString()}` : '';
  return apiRequest<CompanyDto[]>(`/api/companies${suffix}`, signal ? { signal } : {});
}

export function fetchCompany(companyId: string, signal?: AbortSignal): Promise<CompanyDto> {
  return apiRequest<CompanyDto>(
    `/api/companies/${encodeURIComponent(companyId)}`,
    signal ? { signal } : {}
  );
}

export function createCompany(input: CreateCompanyInput): Promise<CompanyDto> {
  return apiRequest<CompanyDto>('/api/companies', { method: 'POST', body: input });
}

export function updateCompany(
  companyId: string,
  input: UpdateCompanyInput
): Promise<CompanyDto> {
  return apiRequest<CompanyDto>(`/api/companies/${encodeURIComponent(companyId)}`, {
    method: 'PATCH',
    body: input
  });
}

export function setCompanyArchived(
  companyId: string,
  archived: boolean
): Promise<CompanyDto> {
  return apiRequest<CompanyDto>(`/api/companies/${encodeURIComponent(companyId)}/archive`, {
    method: 'PATCH',
    body: { archived }
  });
}

export function addCompanyWebsite(
  companyId: string,
  input: CreateWebsiteInput
): Promise<CompanyWebsiteDto> {
  return apiRequest<CompanyWebsiteDto>(
    `/api/companies/${encodeURIComponent(companyId)}/websites`,
    { method: 'POST', body: input }
  );
}

export function deleteCompanyWebsite(websiteId: string): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>(`/api/websites/${encodeURIComponent(websiteId)}`, {
    method: 'DELETE'
  });
}
