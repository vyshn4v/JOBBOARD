import type { AuthSession } from '../entities/AuthSession.js';

export interface CreateAuthSessionParams {
  userId: string;
  encryptedAccessToken: string;
  encryptedRefreshToken: string | null;
  accessTokenExpiresAt: Date;
  expiresAt: Date;
}

export interface AuthSessionRepository {
  create(params: CreateAuthSessionParams): Promise<AuthSession>;
  findActiveById(sessionId: string): Promise<AuthSession | null>;
  updateAccessToken(sessionId: string, encryptedAccessToken: string, accessTokenExpiresAt: Date): Promise<void>;
  deleteById(sessionId: string): Promise<void>;
}
