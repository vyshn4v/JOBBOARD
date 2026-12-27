import {
  ALLOWED_RESUME_MIME_TYPES,
  type CreateDriveUploadSessionInput,
  type CreateResumeInput,
  type DriveUploadSessionDto,
  type PaginatedResponseDto,
  type ResumeDto
} from '../types/index.js';
import { apiRequest } from './client.js';

export type ResumeSortOption = 'recent' | 'title' | 'version' | 'apps';

export interface ResumeQueryParams {
  query?: string;
  archived?: boolean;
  sort?: ResumeSortOption;
  page?: number;
  limit?: number;
}

function buildResumesQueryString(filters?: ResumeQueryParams): string {
  const params = new URLSearchParams();
  if (filters?.archived) {
    params.set('archived', 'true');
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

export interface DriveUploadedFileResponse {
  id: string;
  name?: string;
  mimeType?: string;
  size?: string;
  webViewLink?: string;
}

export function inferResumeMimeType(file: File): string {
  if ((ALLOWED_RESUME_MIME_TYPES as readonly string[]).includes(file.type)) {
    return file.type;
  }
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.pdf')) {
    return 'application/pdf';
  }
  if (lower.endsWith('.doc')) {
    return 'application/msword';
  }
  if (lower.endsWith('.docx')) {
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }
  return file.type || 'application/octet-stream';
}

export function fetchResumes(
  filters?: ResumeQueryParams,
  signal?: AbortSignal
): Promise<ResumeDto[]> {
  return apiRequest<ResumeDto[]>(
    `/api/resumes${buildResumesQueryString(filters)}`,
    signal ? { signal } : {}
  );
}

export function fetchResumesPage(
  filters: ResumeQueryParams & { page: number; limit: number },
  signal?: AbortSignal
): Promise<PaginatedResponseDto<ResumeDto>> {
  return apiRequest<PaginatedResponseDto<ResumeDto>>(
    `/api/resumes${buildResumesQueryString(filters)}`,
    signal ? { signal } : {}
  );
}

export function createResumeUploadSession(
  input: CreateDriveUploadSessionInput
): Promise<DriveUploadSessionDto> {
  return apiRequest<DriveUploadSessionDto>('/api/resumes/upload-session', {
    method: 'POST',
    body: input
  });
}

export function createResumeRecord(input: CreateResumeInput): Promise<ResumeDto> {
  return apiRequest<ResumeDto>('/api/resumes', {
    method: 'POST',
    body: input
  });
}

export function setResumeArchived(resumeId: string, archived: boolean): Promise<ResumeDto> {
  return apiRequest<ResumeDto>(`/api/resumes/${encodeURIComponent(resumeId)}/archive`, {
    method: 'PATCH',
    body: { archived }
  });
}

export function uploadFileDirectlyToDrive(
  uploadUrl: string,
  file: File,
  onProgress: (percent: number) => void
): Promise<DriveUploadedFileResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');

    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    });

    xhr.addEventListener('load', () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const payload = JSON.parse(xhr.responseText) as DriveUploadedFileResponse;
          if (!payload.id) {
            reject(new Error('Google Drive did not return a file ID after upload.'));
            return;
          }
          onProgress(100);
          resolve(payload);
        } catch {
          reject(new Error('Invalid response from Google Drive after upload.'));
        }
        return;
      }
      reject(new Error(`Google Drive upload failed (${xhr.status}).`));
    });

    xhr.addEventListener('error', () => {
      reject(new Error('Network error while uploading directly to Google Drive.'));
    });

    xhr.addEventListener('abort', () => {
      reject(new Error('Google Drive upload was cancelled.'));
    });

    xhr.send(file);
  });
}
