import { DomainError } from '../../../domain/errors/DomainError.js';
import type { ValidateSessionUseCase } from '../../../application/useCases/auth/ValidateSessionUseCase.js';
import type { CookieSigner } from '../../../infrastructure/security/CookieSigner.js';
import { extractVerifiedSessionId } from '../cookies.js';
import type { RouteHandler } from '../router.js';

export type RequireAuthMiddleware = (next: RouteHandler) => RouteHandler;

export function createRequireAuth(
  validateSession: ValidateSessionUseCase,
  cookieSigner: CookieSigner
): RequireAuthMiddleware {
  return (next: RouteHandler): RouteHandler => {
    return async (ctx) => {
      const sessionId = extractVerifiedSessionId(ctx.req, cookieSigner);
      const validated = await validateSession.execute(sessionId);
      if (!validated) {
        throw new DomainError('UNAUTHORIZED', 'Authentication required.');
      }

      ctx.auth = {
        sessionId: validated.sessionId,
        userId: validated.user.id,
        email: validated.user.email
      };

      await next(ctx);
    };
  };
}
