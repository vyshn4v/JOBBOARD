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

    const session = await this.authSessions.findActiveById(sessionId);
    if (!session) {
      return null;
    }

    const user = await this.users.findById(session.userId);
    if (!user) {
      return null;
    }

    const expectedEmail = this.allowedEmail.trim().toLowerCase();
    if (expectedEmail.length > 0 && user.email.trim().toLowerCase() !== expectedEmail) {
      return null;
    }

    return {
      sessionId: session.id,
      user
    };
  }
}
