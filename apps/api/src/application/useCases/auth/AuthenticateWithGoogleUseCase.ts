import { DomainError } from '../../../domain/errors/DomainError.js';
import type { AuthSessionRepository } from '../../../domain/repositories/AuthSessionRepository.js';
import type { UserRepository } from '../../../domain/repositories/UserRepository.js';
import type { GoogleOAuthPort } from '../../../domain/services/GoogleOAuthPort.js';
import type { TokenCipherPort } from '../../../domain/services/TokenCipherPort.js';

const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

export interface AuthenticateWithGoogleResult {
  sessionId: string;
  userId: string;
  email: string;
}

export class AuthenticateWithGoogleUseCase {
  constructor(
    private readonly googleOAuth: GoogleOAuthPort,
    private readonly users: UserRepository,
    private readonly authSessions: AuthSessionRepository,
    private readonly tokenCipher: TokenCipherPort,
    private readonly allowedEmail: string
  ) {}

  async execute(code: string, codeVerifier: string): Promise<AuthenticateWithGoogleResult> {
    const tokens = await this.googleOAuth.exchangeCode(code, codeVerifier);
    const profile = await this.googleOAuth.fetchUserProfile(tokens.accessToken);
    const normalizedEmail = profile.email.trim().toLowerCase();
    const expectedEmail = this.allowedEmail.trim().toLowerCase();

    if (!profile.emailVerified || (expectedEmail.length > 0 && normalizedEmail !== expectedEmail)) {
      throw new DomainError('FORBIDDEN', 'This Google account is not authorized to access JOBBOARD.');
    }

    const user = await this.users.upsertByEmail({
      email: normalizedEmail,
      fullName: profile.name ?? null,
      avatarUrl: profile.picture ?? null
    });

    const session = await this.authSessions.create({
      userId: user.id,
      encryptedAccessToken: this.tokenCipher.encrypt(tokens.accessToken),
      encryptedRefreshToken: tokens.refreshToken ? this.tokenCipher.encrypt(tokens.refreshToken) : null,
      accessTokenExpiresAt: new Date(Date.now() + tokens.expiresInSeconds * 1000),
      expiresAt: new Date(Date.now() + SESSION_DURATION_MS)
    });

    return {
      sessionId: session.id,
      userId: user.id,
      email: user.email
    };
  }
}
