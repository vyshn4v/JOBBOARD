import { createHash, timingSafeEqual } from 'node:crypto';
import type { ValidateSessionUseCase } from '../../../application/useCases/auth/ValidateSessionUseCase.js';
import { DomainError } from '../../../domain/errors/DomainError.js';
import type { UserRepository } from '../../../domain/repositories/UserRepository.js';
import type { CookieSigner } from '../../../infrastructure/security/CookieSigner.js';
import { extractBearerToken, extractVerifiedSessionId } from '../cookies.js';
import type { RouteHandler } from '../router.js';
import type { RequireAuthMiddleware } from './requireAuth.js';

function digestSecret(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

function matchesApiKey(providedKey: string, configuredKey: string): boolean {
  const expected = configuredKey.trim();
  const provided = providedKey.trim();
  if (expected.length === 0 || provided.length === 0) {
    return false;
  }
  return timingSafeEqual(digestSecret(provided), digestSecret(expected));
}

function extractApiKeyHeader(rawHeader: string | string[] | undefined): string | null | undefined {
  if (rawHeader === undefined) {
    return undefined;
  }
  if (typeof rawHeader !== 'string') {
    return null;
  }
  const trimmed = rawHeader.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function createRequireMuseAuth(
  validateSession: ValidateSessionUseCase,
  cookieSigner: CookieSigner,
  users: UserRepository,
  allowedGoogleEmail: string,
  museApiKey: string
): RequireAuthMiddleware {
  async function resolveOwnerAuth() {
    const user = await users.findByEmail(allowedGoogleEmail.trim().toLowerCase());
    if (!user) {
      throw new DomainError(
        'UNAUTHORIZED',
        'Owner account has not signed in via Google OAuth yet.'
      );
    }
    return {
      sessionId: '',
      userId: user.id,
      email: user.email,
      authMethod: 'muse_api_key' as const
    };
  }

  return (next: RouteHandler): RouteHandler => {
    return async (ctx) => {
      const apiKeyHeader = extractApiKeyHeader(ctx.req.headers['x-api-key']);
      if (apiKeyHeader !== undefined) {
        if (!apiKeyHeader || !matchesApiKey(apiKeyHeader, museApiKey)) {
          throw new DomainError('UNAUTHORIZED', 'Invalid API key.');
        }
        ctx.auth = await resolveOwnerAuth();
        await next(ctx);
        return;
      }

      const bearerToken = extractBearerToken(ctx.req);
      if (bearerToken && matchesApiKey(bearerToken, museApiKey)) {
        ctx.auth = await resolveOwnerAuth();
        await next(ctx);
        return;
      }

      const sessionId = extractVerifiedSessionId(ctx.req, cookieSigner);
      const validated = await validateSession.execute(sessionId);
      if (!validated) {
        throw new DomainError('UNAUTHORIZED', 'Authentication required.');
      }

      ctx.auth = {
        sessionId: validated.sessionId,
        userId: validated.user.id,
        email: validated.user.email,
        authMethod: 'session'
      };
      await next(ctx);
    };
  };
}
