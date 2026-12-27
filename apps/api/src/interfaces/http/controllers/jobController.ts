import type {
  AddJobApplicationNoteInput,
  CreateJobApplicationInput,
  UpdateJobApplicationInput,
  UpdateJobArchiveInput,
  UpdateJobStatusInput
} from '@jobboard/shared';
import type {
  AddJobApplicationNoteUseCase,
  CreateJobApplicationUseCase,
  GetJobApplicationDetailUseCase,
  ListJobApplicationsUseCase,
  SetJobArchiveUseCase,
  UpdateJobApplicationUseCase,
  UpdateJobStatusUseCase
} from '../../../application/useCases/jobs/JobApplicationUseCases.js';
import { requireAuthContext, requireRouteParam, sendJson } from '../context.js';
import { readJsonBody } from '../requestBody.js';
import type { RouteHandler } from '../router.js';

export interface JobControllerDependencies {
  listJobs: ListJobApplicationsUseCase;
  getJobDetail: GetJobApplicationDetailUseCase;
  createJob: CreateJobApplicationUseCase;
  updateJob: UpdateJobApplicationUseCase;
  updateJobStatus: UpdateJobStatusUseCase;
  addJobNote: AddJobApplicationNoteUseCase;
  setJobArchive: SetJobArchiveUseCase;
}

export interface JobController {
  list: RouteHandler;
  getById: RouteHandler;
  create: RouteHandler;
  update: RouteHandler;
  updateStatus: RouteHandler;
  addNote: RouteHandler;
  setArchived: RouteHandler;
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
        page: ctx.url.searchParams.get('page') ?? undefined,
        limit: ctx.url.searchParams.get('limit') ?? undefined
      });
      sendJson(ctx.res, 200, items);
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

    async setArchived(ctx) {
      const auth = requireAuthContext(ctx);
      const jobId = requireRouteParam(ctx, 'id');
      const body = await readJsonBody<UpdateJobArchiveInput>(ctx.req);
      const updated = await deps.setJobArchive.execute(auth.userId, jobId, body.archived);
      sendJson(ctx.res, 200, updated);
    }
  };
}
