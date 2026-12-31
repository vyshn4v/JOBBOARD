import type {
  CompanyDto,
  CompanyWebsiteDto,
  CreateCompanyInput,
  CreateWebsiteInput,
  PaginatedResponseDto,
  UpdateCompanyInput
} from '../types/index.js';
import { apiRequest } from './client.js';

export type CompanySortOption = 'name' | 'recent' | 'apps' | 'cautious';

export interface CompanyQueryParams {
  query?: string;
  archived?: boolean;
  cautious?: boolean;
  hasApplications?: boolean;
  sort?: CompanySortOption;
  page?: number;
  limit?: number;
}

function buildCompaniesQueryString(filters?: CompanyQueryParams): string {
  const params = new URLSearchParams();
  if (filters?.archived) {
    params.set('archived', 'true');
  }
  if (filters?.cautious === true) {
    params.set('cautious', 'true');
  } else if (filters?.cautious === false) {
    params.set('cautious', 'false');
  }
  if (filters?.hasApplications === true) {
    params.set('hasApplications', 'true');
  } else if (filters?.hasApplications === false) {
    params.set('hasApplications', 'false');
  }
  if (filters?.sort) {
    params.set('sort', filters.sort);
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

export function fetchCompanies(
  filters?: CompanyQueryParams,
  signal?: AbortSignal
): Promise<CompanyDto[]> {
  return apiRequest<CompanyDto[]>(
    `/api/companies${buildCompaniesQueryString(filters)}`,
    signal ? { signal } : {}
  );
}

export function fetchCompaniesPage(
  filters: CompanyQueryParams & { page: number; limit: number },
  signal?: AbortSignal
): Promise<PaginatedResponseDto<CompanyDto>> {
  return apiRequest<PaginatedResponseDto<CompanyDto>>(
    `/api/companies${buildCompaniesQueryString(filters)}`,
    signal ? { signal } : {}
  );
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
