import type {
  ApplicationStatus,
  CreateJobApplicationInput,
  JobApplicationDetailDto,
  JobApplicationListItemDto,
  PaginatedResponseDto,
  UpdateJobApplicationInput
} from '../types/index.js';
import { apiRequest } from './client.js';

export interface JobApplicationQueryParams {
  status?: string;
  companyId?: string;
  query?: string;
  sort?: string;
  archived?: boolean;
  page?: number;
  limit?: number;
}

function buildJobsQueryString(filters?: JobApplicationQueryParams): string {
  const params = new URLSearchParams();
  if (filters?.archived) {
    params.set('archived', 'true');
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
