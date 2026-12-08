export interface AuthSession {
  id: string;
  userId: string;
  encryptedAccessToken: string;
  encryptedRefreshToken: string | null;
  accessTokenExpiresAt: Date;
  createdAt: Date;
  expiresAt: Date;
}
