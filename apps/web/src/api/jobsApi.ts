import type {
  ApplicationStatus,
  CreateJobApplicationInput,
  JobApplicationDetailDto,
  JobApplicationListItemDto,
  UpdateJobApplicationInput
} from '../types/index.js';
import { apiRequest } from './client.js';

export function fetchJobApplications(
  filters?: {
    status?: string;
    companyId?: string;
    query?: string;
    sort?: string;
    archived?: boolean;
  },
  signal?: AbortSignal
): Promise<JobApplicationListItemDto[]> {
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
  const suffix = params.toString() ? `?${params.toString()}` : '';
  return apiRequest<JobApplicationListItemDto[]>(
    `/api/jobs${suffix}`,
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
