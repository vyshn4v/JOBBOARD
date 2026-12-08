import type { CreateDriveUploadSessionInput, CreateResumeInput } from '@jobboard/shared';
import type { CreateResumeUploadSessionUseCase } from '../../../application/useCases/resumes/CreateResumeUploadSessionUseCase.js';
import type {
  CreateResumeUseCase,
  ListResumesUseCase
} from '../../../application/useCases/resumes/ResumeUseCases.js';
import { DomainError } from '../../../domain/errors/DomainError.js';
import { requireAuthContext, sendJson } from '../context.js';
import { readJsonBody } from '../requestBody.js';
import type { RouteHandler } from '../router.js';

export interface ResumeControllerDependencies {
  listResumes: ListResumesUseCase;
  createUploadSession: CreateResumeUploadSessionUseCase;
  createResume: CreateResumeUseCase;
  appOrigin: string;
  nodeEnv: string;
}

export interface ResumeController {
  list: RouteHandler;
  createUploadSession: RouteHandler;
  create: RouteHandler;
}

function resolveValidatedOrigin(
  rawOriginHeader: string | undefined,
  appOrigin: string,
  nodeEnv: string
): string {
  const normalizedDefault = appOrigin.replace(/\/+$/, '');
  if (!rawOriginHeader || rawOriginHeader.trim().length === 0) {
    return normalizedDefault;
  }

  const candidate = rawOriginHeader.trim().replace(/\/+$/, '');
  const allowedOrigins = new Set<string>([normalizedDefault]);
  if (nodeEnv !== 'production') {
    allowedOrigins.add('http://localhost:5173');
    allowedOrigins.add('http://127.0.0.1:5173');
    allowedOrigins.add('http://localhost:4000');
    allowedOrigins.add('http://127.0.0.1:4000');
  }

  if (!allowedOrigins.has(candidate)) {
    throw new DomainError('FORBIDDEN', 'Origin is not permitted for Google Drive upload.');
  }

  return candidate;
}

export function createResumeController(
  deps: ResumeControllerDependencies
): ResumeController {
  return {
    async list(ctx) {
      const auth = requireAuthContext(ctx);
      const items = await deps.listResumes.execute(auth.userId);
      sendJson(ctx.res, 200, items);
    },

    async createUploadSession(ctx) {
      const auth = requireAuthContext(ctx);
      const origin = resolveValidatedOrigin(
        ctx.req.headers.origin,
        deps.appOrigin,
        deps.nodeEnv
      );
      const body = await readJsonBody<CreateDriveUploadSessionInput>(ctx.req);
      const session = await deps.createUploadSession.execute(
        auth.userId,
        auth.sessionId,
        origin,
        body
      );
      sendJson(ctx.res, 201, session);
    },

    async create(ctx) {
      const auth = requireAuthContext(ctx);
      const body = await readJsonBody<CreateResumeInput>(ctx.req);
      const created = await deps.createResume.execute(auth.userId, auth.sessionId, body);
      sendJson(ctx.res, 201, created);
    }
  };
}
