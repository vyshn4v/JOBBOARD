import type {
  ApplicationStatus,
  CautiousApplicationMatchDto,
  CreateJobApplicationInput,
  JobApplicationDetailDto,
  JobApplicationListItemDto,
  PaginatedResponseDto,
  PromoteDraftJobApplicationInput,
  UpdateDraftJobApplicationInput,
  UpdateJobApplicationInput,
  UpdateJobCautionInput
} from '../types/index.js';
import { apiRequest } from './client.js';

export interface JobApplicationQueryParams {
  status?: string;
  companyId?: string;
  query?: string;
  sort?: string;
  archived?: boolean;
  cautious?: boolean;
  draft?: boolean;
  page?: number;
  limit?: number;
}

export interface CautionLookupQueryParams {
  companyId?: string;
  companyName?: string;
  hrIds?: string[];
}

function buildJobsQueryString(filters?: JobApplicationQueryParams): string {
  const params = new URLSearchParams();
  if (filters?.draft) {
    params.set('draft', 'true');
  }
  if (filters?.archived) {
    params.set('archived', 'true');
  }
  if (filters?.cautious === true) {
    params.set('cautious', 'true');
  } else if (filters?.cautious === false) {
    params.set('cautious', 'false');
  }
  if (filters?.status && filters.status !== 'ALL') {
    params.set('status', filters.status);
  }
  if (filters?.companyId && filters.companyId !== 'ALL') {
    params.set('companyId', filters.companyId);
  }
  if (filters?.query && filters.query.trim().length > 0) {
    params.set('q', filters.query.trim());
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
  return params.toString() ? `?${params.toString()}` : '';
}

export function fetchJobApplications(
  filters?: JobApplicationQueryParams,
  signal?: AbortSignal
): Promise<JobApplicationListItemDto[]> {
  return apiRequest<JobApplicationListItemDto[]>(
    `/api/jobs${buildJobsQueryString(filters)}`,
    signal ? { signal } : {}
  );
}

export function fetchJobApplicationsPage(
  filters: JobApplicationQueryParams & { page: number; limit: number },
  signal?: AbortSignal
): Promise<PaginatedResponseDto<JobApplicationListItemDto>> {
  return apiRequest<PaginatedResponseDto<JobApplicationListItemDto>>(
    `/api/jobs${buildJobsQueryString(filters)}`,
    signal ? { signal } : {}
  );
}

export function fetchJobApplicationDetail(
  jobId: string,
  signal?: AbortSignal
): Promise<JobApplicationDetailDto> {
  return apiRequest<JobApplicationDetailDto>(
    `/api/jobs/${encodeURIComponent(jobId)}`,
    signal ? { signal } : {}
  );
}

export function createJobApplication(
  input: CreateJobApplicationInput
): Promise<JobApplicationDetailDto> {
  return apiRequest<JobApplicationDetailDto>('/api/jobs', {
    method: 'POST',
    body: input
  });
}

export function updateJobApplicationStatus(
  jobId: string,
  status: ApplicationStatus
): Promise<JobApplicationDetailDto> {
  return apiRequest<JobApplicationDetailDto>(
    `/api/jobs/${encodeURIComponent(jobId)}/status`,
    {
      method: 'PATCH',
      body: { status }
    }
  );
}

export function addJobApplicationNote(
  jobId: string,
  content: string
): Promise<JobApplicationDetailDto> {
  return apiRequest<JobApplicationDetailDto>(
    `/api/jobs/${encodeURIComponent(jobId)}/notes`,
    {
      method: 'POST',
      body: { content }
    }
  );
}

export function updateJobApplication(
  jobId: string,
  input: UpdateJobApplicationInput
): Promise<JobApplicationDetailDto> {
  return apiRequest<JobApplicationDetailDto>(`/api/jobs/${encodeURIComponent(jobId)}`, {
    method: 'PATCH',
    body: input
  });
}

export function updateDraftJobApplication(
  jobId: string,
  input: UpdateDraftJobApplicationInput
): Promise<JobApplicationDetailDto> {
  return apiRequest<JobApplicationDetailDto>(
    `/api/jobs/${encodeURIComponent(jobId)}/draft`,
    {
      method: 'PATCH',
      body: input
    }
  );
}

export function promoteDraftJobApplication(
  jobId: string,
  input: PromoteDraftJobApplicationInput = {}
): Promise<JobApplicationDetailDto> {
  return apiRequest<JobApplicationDetailDto>(
    `/api/jobs/${encodeURIComponent(jobId)}/promote`,
    {
      method: 'POST',
      body: input
    }
  );
}

export function setJobApplicationCaution(
  jobId: string,
  input: UpdateJobCautionInput
): Promise<JobApplicationDetailDto> {
  return apiRequest<JobApplicationDetailDto>(
    `/api/jobs/${encodeURIComponent(jobId)}/caution`,
    {
      method: 'PATCH',
      body: input
    }
  );
}

export function fetchCautiousMatches(
  lookup: CautionLookupQueryParams,
  signal?: AbortSignal
): Promise<CautiousApplicationMatchDto[]> {
  const params = new URLSearchParams();
  if (lookup.companyId && lookup.companyId.trim().length > 0) {
    params.set('companyId', lookup.companyId.trim());
  }
  if (lookup.companyName && lookup.companyName.trim().length > 0) {
    params.set('companyName', lookup.companyName.trim());
  }
  if (lookup.hrIds && lookup.hrIds.length > 0) {
    params.set('hrIds', lookup.hrIds.join(','));
  }
  const query = params.toString();
  if (!query) {
    return Promise.resolve([]);
  }
  return apiRequest<CautiousApplicationMatchDto[]>(
    `/api/jobs/cautions?${query}`,
    signal ? { signal } : {}
  );
}

export function setJobApplicationArchived(
  jobId: string,
  archived: boolean
): Promise<JobApplicationDetailDto> {
  return apiRequest<JobApplicationDetailDto>(
    `/api/jobs/${encodeURIComponent(jobId)}/archive`,
    {
      method: 'PATCH',
      body: { archived }
    }
  );
}

export function deleteDraftJobApplication(jobId: string): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>(`/api/jobs/${encodeURIComponent(jobId)}/draft`, {
    method: 'DELETE'
  });
}
