import type {
  CreateDriveUploadSessionInput,
  CreateResumeInput,
  UpdateResumeArchiveInput
} from '@jobboard/shared';
import type { CreateResumeUploadSessionUseCase } from '../../../application/useCases/resumes/CreateResumeUploadSessionUseCase.js';
import type {
  CreateResumeUseCase,
  ListResumesUseCase,
  SetResumeArchiveUseCase
} from '../../../application/useCases/resumes/ResumeUseCases.js';
import { DomainError } from '../../../domain/errors/DomainError.js';
import { requireAuthContext, requireRouteParam, sendJson } from '../context.js';
import { readJsonBody } from '../requestBody.js';
import type { RouteHandler } from '../router.js';

export interface ResumeControllerDependencies {
  listResumes: ListResumesUseCase;
  createUploadSession: CreateResumeUploadSessionUseCase;
  createResume: CreateResumeUseCase;
  setResumeArchive: SetResumeArchiveUseCase;
  appOrigin: string;
  nodeEnv: string;
}

export interface ResumeController {
  list: RouteHandler;
  createUploadSession: RouteHandler;
  create: RouteHandler;
  setArchived: RouteHandler;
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
      const items = await deps.listResumes.execute(auth.userId, {
        query: ctx.url.searchParams.get('q') ?? undefined,
        archived: ctx.url.searchParams.get('archived') ?? undefined,
        sort: ctx.url.searchParams.get('sort') ?? undefined,
        page: ctx.url.searchParams.get('page') ?? undefined,
        limit: ctx.url.searchParams.get('limit') ?? undefined
      });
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
    },

    async setArchived(ctx) {
      const auth = requireAuthContext(ctx);
      const resumeId = requireRouteParam(ctx, 'id');
      const body = await readJsonBody<UpdateResumeArchiveInput>(ctx.req);
      const updated = await deps.setResumeArchive.execute(auth.userId, resumeId, body.archived);
      sendJson(ctx.res, 200, updated);
    }
  };
}
