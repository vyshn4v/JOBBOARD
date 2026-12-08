import type { AuthSessionRepository } from '../../../domain/repositories/AuthSessionRepository.js';

export class LogoutUseCase {
  constructor(private readonly authSessions: AuthSessionRepository) {}

  async execute(sessionId: string | null): Promise<void> {
    if (!sessionId) {
      return;
    }
    await this.authSessions.deleteById(sessionId);
  }
}
