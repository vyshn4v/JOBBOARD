import type { AuthSessionStateDto } from '@jobboard/shared';
import type { ValidateSessionUseCase } from './ValidateSessionUseCase.js';

export class GetCurrentUserUseCase {
  constructor(private readonly validateSession: ValidateSessionUseCase) {}

  async execute(sessionId: string | null): Promise<AuthSessionStateDto> {
    const validated = await this.validateSession.execute(sessionId);
    if (!validated) {
      return {
        authenticated: false,
        user: null
      };
    }

    const { user } = validated;
    return {
      authenticated: true,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        avatarUrl: user.avatarUrl,
        driveFolderId: user.driveFolderId
      }
    };
  }
}
