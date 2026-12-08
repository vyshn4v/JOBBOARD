import type { EnsureDriveFolderUseCase } from '../../../application/useCases/resumes/EnsureDriveFolderUseCase.js';
import { requireAuthContext, sendJson } from '../context.js';
import type { RouteHandler } from '../router.js';

export interface DriveController {
  getFolder: RouteHandler;
  ensureFolder: RouteHandler;
}

export function createDriveController(
  ensureDriveFolder: EnsureDriveFolderUseCase
): DriveController {
  return {
    async getFolder(ctx) {
      const auth = requireAuthContext(ctx);
      const status = await ensureDriveFolder.getStatus(auth.userId);
      sendJson(ctx.res, 200, status);
    },

    async ensureFolder(ctx) {
      const auth = requireAuthContext(ctx);
      const result = await ensureDriveFolder.ensure(auth.userId, auth.sessionId);
      sendJson(ctx.res, 200, result);
    }
  };
}
