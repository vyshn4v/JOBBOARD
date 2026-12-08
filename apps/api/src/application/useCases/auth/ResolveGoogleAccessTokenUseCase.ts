import { DomainError } from '../../../domain/errors/DomainError.js';
import type { AuthSessionRepository } from '../../../domain/repositories/AuthSessionRepository.js';
import type { GoogleOAuthPort } from '../../../domain/services/GoogleOAuthPort.js';
import type { TokenCipherPort } from '../../../domain/services/TokenCipherPort.js';

const EXPIRY_BUFFER_MS = 60 * 1000;

export class ResolveGoogleAccessTokenUseCase {
  constructor(
    private readonly authSessions: AuthSessionRepository,
    private readonly googleOAuth: GoogleOAuthPort,
    private readonly tokenCipher: TokenCipherPort
  ) {}

  async execute(sessionId: string): Promise<string> {
    const session = await this.authSessions.findActiveById(sessionId);
    if (!session) {
      throw new DomainError('UNAUTHORIZED', 'Active session not found.');
    }

    if (session.accessTokenExpiresAt.getTime() > Date.now() + EXPIRY_BUFFER_MS) {
      return this.tokenCipher.decrypt(session.encryptedAccessToken);
    }

    if (!session.encryptedRefreshToken) {
      throw new DomainError('UNAUTHORIZED', 'Google OAuth session expired. Please sign in again.');
    }

    const refreshToken = this.tokenCipher.decrypt(session.encryptedRefreshToken);
    const refreshed = await this.googleOAuth.refreshAccessToken(refreshToken);
    const updatedExpiresAt = new Date(Date.now() + refreshed.expiresInSeconds * 1000);

    await this.authSessions.updateAccessToken(
      session.id,
      this.tokenCipher.encrypt(refreshed.accessToken),
      updatedExpiresAt
    );

    return refreshed.accessToken;
  }
}
