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

export interface MobileAuthExchangeInput {
  code: string;
  codeVerifier: string;
}

export interface MobileAuthExchangeResultDto {
  token: string;
  user: AuthUserDto;
  expiresAt: string;
}

export interface HealthStatusDto {
  status: 'ok' | 'degraded';
  service: string;
  database: 'connected' | 'not_configured' | 'error';
  redis?: 'connected' | 'not_configured' | 'error';
  rssMb: number;
  heapUsedMb: number;
  uptimeSeconds: number;
}
