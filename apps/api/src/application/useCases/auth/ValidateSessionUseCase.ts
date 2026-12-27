import type { User } from '../../../domain/entities/User.js';
import type { AuthSessionRepository } from '../../../domain/repositories/AuthSessionRepository.js';
import type { UserRepository } from '../../../domain/repositories/UserRepository.js';

export interface ValidatedSession {
  sessionId: string;
  user: User;
}

export class ValidateSessionUseCase {
  constructor(
    private readonly authSessions: AuthSessionRepository,
    private readonly users: UserRepository,
    private readonly allowedEmail: string
  ) {}

  async execute(sessionId: string | null): Promise<ValidatedSession | null> {
    if (!sessionId) {
      return null;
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

    const expectedEmail = this.allowedEmail.trim().toLowerCase();
    if (expectedEmail.length > 0 && user.email.trim().toLowerCase() !== expectedEmail) {
      return null;
    }

    return {
      sessionId: sessionIdToReturn,
      user
    };
  }
}
