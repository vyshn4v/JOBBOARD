export interface AuthUserDto {
  id: string;
  email: string;
  fullName: string | null;
  avatarUrl: string | null;
  driveFolderId: string | null;
}

export interface AuthSessionStateDto {
  authenticated: boolean;
  user: AuthUserDto | null;
}

export interface HealthStatusDto {
  status: 'ok' | 'degraded';
  service: string;
  database: 'connected' | 'not_configured' | 'error';
  rssMb: number;
  heapUsedMb: number;
  uptimeSeconds: number;
}
