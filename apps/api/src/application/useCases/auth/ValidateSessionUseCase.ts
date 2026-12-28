import type { User } from '../../../domain/entities/User.js';
import type { AuthSessionRepository } from '../../../domain/repositories/AuthSessionRepository.js';
import type { UserRepository } from '../../../domain/repositories/UserRepository.js';
import type { CachePort } from '../../../domain/services/CachePort.js';
import { CACHE_TTLS, cacheKeys, cacheScopes } from '../../cache/cacheKeys.js';

export interface ValidatedSession {
  sessionId: string;
  user: User;
}

interface CachedValidatedSession {
  sessionId: string;
  user: Omit<User, 'createdAt' | 'updatedAt'> & {
    createdAt: string;
    updatedAt: string;
  };
}

function hydrateCachedSession(cached: CachedValidatedSession): ValidatedSession {
  return {
    sessionId: cached.sessionId,
    user: {
      ...cached.user,
      createdAt: new Date(cached.user.createdAt),
      updatedAt: new Date(cached.user.updatedAt)
    }
  };
}

export class ValidateSessionUseCase {
  constructor(
    private readonly authSessions: AuthSessionRepository,
    private readonly users: UserRepository,
    private readonly allowedEmail: string,
    private readonly cache?: CachePort
  ) {}

  async execute(sessionId: string | null): Promise<ValidatedSession | null> {
    if (!sessionId) {
      return null;
    }

    const expectedEmail = this.allowedEmail.trim().toLowerCase();
    const cacheKey = cacheKeys.authSession(sessionId);

    if (this.cache) {
      const cached = await this.cache.get<CachedValidatedSession>(cacheKey);
      if (cached) {
        const hydrated = hydrateCachedSession(cached);
        if (
          expectedEmail.length > 0 &&
          hydrated.user.email.trim().toLowerCase() !== expectedEmail
        ) {
          return null;
        }
        return hydrated;
      }
    }

    let sessionIdToReturn: string;
    let user: User;

    if (typeof this.authSessions.findActiveSessionWithUser === 'function') {
      const joined = await this.authSessions.findActiveSessionWithUser(sessionId);
      if (!joined) {
        return null;
      }
      sessionIdToReturn = joined.sessionId;
      user = joined.user;
    } else {
      const session = await this.authSessions.findActiveById(sessionId);
      if (!session) {
        return null;
      }

      const foundUser = await this.users.findById(session.userId);
      if (!foundUser) {
        return null;
      }
      sessionIdToReturn = session.id;
      user = foundUser;
    }

    if (expectedEmail.length > 0 && user.email.trim().toLowerCase() !== expectedEmail) {
      return null;
    }

    if (this.cache) {
      const payload: CachedValidatedSession = {
        sessionId: sessionIdToReturn,
        user: {
          ...user,
          createdAt: user.createdAt.toISOString(),
          updatedAt: user.updatedAt.toISOString()
        }
      };
      await this.cache.set(cacheKey, payload, {
        ttlSeconds: CACHE_TTLS.session,
        scopes: [cacheScopes.authUser(user.id)]
      });
    }

    return {
      sessionId: sessionIdToReturn,
      user
    };
  }
}
