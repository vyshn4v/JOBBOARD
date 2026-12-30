import type {
  AddJobApplicationNoteInput,
  CreateJobApplicationInput,
  PromoteDraftJobApplicationInput,
  UpdateDraftJobApplicationInput,
  UpdateJobApplicationInput,
  UpdateJobArchiveInput,
  UpdateJobCautionInput,
  UpdateJobStatusInput
} from '@jobboard/shared';
import type {
  AddJobApplicationNoteUseCase,
  CreateJobApplicationUseCase,
  DeleteDraftJobApplicationUseCase,
  FindCautiousMatchesUseCase,
  GetJobApplicationDetailUseCase,
  ListJobApplicationsUseCase,
  PromoteDraftJobApplicationUseCase,
  SetJobArchiveUseCase,
  SetJobCautionUseCase,
  UpdateDraftJobApplicationUseCase,
  UpdateJobApplicationUseCase,
  UpdateJobStatusUseCase
} from '../../../application/useCases/jobs/JobApplicationUseCases.js';
import { DomainError } from '../../../domain/errors/DomainError.js';
import { requireAuthContext, requireRouteParam, sendJson } from '../context.js';
import { readJsonBody } from '../requestBody.js';
import type { RouteHandler } from '../router.js';

export interface JobControllerDependencies {
  listJobs: ListJobApplicationsUseCase;
  getJobDetail: GetJobApplicationDetailUseCase;
  findCautiousMatches: FindCautiousMatchesUseCase;
  createJob: CreateJobApplicationUseCase;
  updateJob: UpdateJobApplicationUseCase;
  updateDraft: UpdateDraftJobApplicationUseCase;
  promoteDraft: PromoteDraftJobApplicationUseCase;
  updateJobStatus: UpdateJobStatusUseCase;
  addJobNote: AddJobApplicationNoteUseCase;
  setJobCaution: SetJobCautionUseCase;
  setJobArchive: SetJobArchiveUseCase;
  deleteDraft: DeleteDraftJobApplicationUseCase;
}

export interface JobController {
  list: RouteHandler;
  getCautions: RouteHandler;
  getById: RouteHandler;
  create: RouteHandler;
  update: RouteHandler;
  updateDraft: RouteHandler;
  promoteDraft: RouteHandler;
  updateStatus: RouteHandler;
  addNote: RouteHandler;
  setCaution: RouteHandler;
  setArchived: RouteHandler;
  removeDraft: RouteHandler;
}

async function readOptionalJsonBody<T extends object>(req: Parameters<typeof readJsonBody>[0]): Promise<T> {
  try {
    return await readJsonBody<T>(req);
  } catch (error) {
    if (error instanceof DomainError && error.message === 'Request body is required.') {
      return {} as T;
    }
    throw error;
  }
}

export function createJobController(deps: JobControllerDependencies): JobController {
  return {
    async list(ctx) {
      const auth = requireAuthContext(ctx);
      const items = await deps.listJobs.execute(auth.userId, {
        status: ctx.url.searchParams.get('status') ?? undefined,
        companyId: ctx.url.searchParams.get('companyId') ?? undefined,
        query: ctx.url.searchParams.get('q') ?? undefined,
        sort: ctx.url.searchParams.get('sort') ?? undefined,
        archived: ctx.url.searchParams.get('archived') ?? undefined,
        cautious: ctx.url.searchParams.get('cautious') ?? undefined,
        draft: ctx.url.searchParams.get('draft') ?? undefined,
        page: ctx.url.searchParams.get('page') ?? undefined,
        limit: ctx.url.searchParams.get('limit') ?? undefined
      });
      sendJson(ctx.res, 200, items);
    },

    async getCautions(ctx) {
      const auth = requireAuthContext(ctx);
      const matches = await deps.findCautiousMatches.execute(auth.userId, {
        companyId: ctx.url.searchParams.get('companyId') ?? undefined,
        companyName: ctx.url.searchParams.get('companyName') ?? undefined,
        hrIds: ctx.url.searchParams.get('hrIds') ?? undefined
      });
      sendJson(ctx.res, 200, matches);
    },

    async getById(ctx) {
      const auth = requireAuthContext(ctx);
      const jobId = requireRouteParam(ctx, 'id');
      const detail = await deps.getJobDetail.execute(auth.userId, jobId);
      sendJson(ctx.res, 200, detail);
    },

    async create(ctx) {
      const auth = requireAuthContext(ctx);
      const body = await readJsonBody<CreateJobApplicationInput>(ctx.req);
      const created = await deps.createJob.execute(auth.userId, auth.sessionId, body);
      sendJson(ctx.res, 201, created);
    },

    async update(ctx) {
      const auth = requireAuthContext(ctx);
      const jobId = requireRouteParam(ctx, 'id');
      const body = await readJsonBody<UpdateJobApplicationInput>(ctx.req);
      const updated = await deps.updateJob.execute(auth.userId, jobId, body);
      sendJson(ctx.res, 200, updated);
    },

    async updateDraft(ctx) {
      const auth = requireAuthContext(ctx);
      const jobId = requireRouteParam(ctx, 'id');
      const body = await readJsonBody<UpdateDraftJobApplicationInput>(ctx.req);
      const updated = await deps.updateDraft.execute(auth.userId, auth.sessionId, jobId, body, {
        allowDriveVerification: true
      });
      sendJson(ctx.res, 200, updated);
    },

    async promoteDraft(ctx) {
      const auth = requireAuthContext(ctx);
      const jobId = requireRouteParam(ctx, 'id');
      const body = await readOptionalJsonBody<PromoteDraftJobApplicationInput>(ctx.req);
      const promoted = await deps.promoteDraft.execute(auth.userId, jobId, body);
      sendJson(ctx.res, 200, promoted);
    },

    async updateStatus(ctx) {
      const auth = requireAuthContext(ctx);
      const jobId = requireRouteParam(ctx, 'id');
      const body = await readJsonBody<UpdateJobStatusInput>(ctx.req);
      const updated = await deps.updateJobStatus.execute(auth.userId, jobId, body.status);
      sendJson(ctx.res, 200, updated);
    },

    async addNote(ctx) {
      const auth = requireAuthContext(ctx);
      const jobId = requireRouteParam(ctx, 'id');
      const body = await readJsonBody<AddJobApplicationNoteInput>(ctx.req);
      const updated = await deps.addJobNote.execute(auth.userId, jobId, body.content);
      sendJson(ctx.res, 201, updated);
    },

    async setCaution(ctx) {
      const auth = requireAuthContext(ctx);
      const jobId = requireRouteParam(ctx, 'id');
      const body = await readJsonBody<UpdateJobCautionInput>(ctx.req);
      const updated = await deps.setJobCaution.execute(
        auth.userId,
        jobId,
        body.cautious,
        body.reason
      );
      sendJson(ctx.res, 200, updated);
    },

    async setArchived(ctx) {
      const auth = requireAuthContext(ctx);
      const jobId = requireRouteParam(ctx, 'id');
      const body = await readJsonBody<UpdateJobArchiveInput>(ctx.req);
      const updated = await deps.setJobArchive.execute(auth.userId, jobId, body.archived);
      sendJson(ctx.res, 200, updated);
    },

    async removeDraft(ctx) {
      const auth = requireAuthContext(ctx);
      const jobId = requireRouteParam(ctx, 'id');
      await deps.deleteDraft.execute(auth.userId, jobId);
      sendJson(ctx.res, 200, { ok: true });
    }
  };
}
