import type { AuthSession } from '../entities/AuthSession.js';
import type { User } from '../entities/User.js';

export interface ActiveSessionWithUser {
  sessionId: string;
  user: User;
}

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
  findActiveSessionWithUser?(sessionId: string): Promise<ActiveSessionWithUser | null>;
  updateAccessToken(sessionId: string, encryptedAccessToken: string, accessTokenExpiresAt: Date): Promise<void>;
  deleteById(sessionId: string): Promise<void>;
}
