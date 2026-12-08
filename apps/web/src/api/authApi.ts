import type { AuthSessionStateDto, DriveFolderStatus } from '../types/index.js';
import { apiRequest } from './client.js';

export function fetchCurrentSession(signal?: AbortSignal): Promise<AuthSessionStateDto> {
  return apiRequest<AuthSessionStateDto>('/api/auth/me', signal ? { signal } : {});
}

export function logoutSession(): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
}

export function fetchDriveFolderStatus(signal?: AbortSignal): Promise<DriveFolderStatus> {
  return apiRequest<DriveFolderStatus>('/api/drive/folder', signal ? { signal } : {});
}

export function ensureDriveFolder(): Promise<DriveFolderStatus> {
  return apiRequest<DriveFolderStatus>('/api/drive/folder', { method: 'POST' });
}
