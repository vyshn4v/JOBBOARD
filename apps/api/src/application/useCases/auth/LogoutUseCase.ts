import type { AuthSessionRepository } from '../../../domain/repositories/AuthSessionRepository.js';
import type { CachePort } from '../../../domain/services/CachePort.js';
import { cacheKeys } from '../../cache/cacheKeys.js';

export class LogoutUseCase {
  constructor(
    private readonly authSessions: AuthSessionRepository,
    private readonly cache?: CachePort
  ) {}

  async execute(sessionId: string | null): Promise<void> {
    if (!sessionId) {
      return;
    }
    await this.authSessions.deleteById(sessionId);
    if (this.cache) {
      await this.cache.delete(cacheKeys.authSession(sessionId));
    }
  }
}
