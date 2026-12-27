import type {
  CreateHrContactInput,
  UpdateHrArchiveInput,
  UpdateHrContactInput
} from '@jobboard/shared';
import type {
  CreateHrContactUseCase,
  GetHrContactUseCase,
  ListHrContactsUseCase,
  SetHrArchiveUseCase,
  UpdateHrContactUseCase
} from '../../../application/useCases/hrs/HrUseCases.js';
import { requireAuthContext, requireRouteParam, sendJson } from '../context.js';
import { readJsonBody } from '../requestBody.js';
import type { RouteHandler } from '../router.js';

export interface HrControllerDependencies {
  listHrs: ListHrContactsUseCase;
  getHr: GetHrContactUseCase;
  createHr: CreateHrContactUseCase;
  updateHr: UpdateHrContactUseCase;
  setHrArchive: SetHrArchiveUseCase;
}

export interface HrController {
  list: RouteHandler;
  getById: RouteHandler;
  create: RouteHandler;
  update: RouteHandler;
  setArchived: RouteHandler;
}

export function createHrController(deps: HrControllerDependencies): HrController {
  return {
    async list(ctx) {
      const auth = requireAuthContext(ctx);
      const items = await deps.listHrs.execute(auth.userId, {
        companyId: ctx.url.searchParams.get('companyId') ?? undefined,
        query: ctx.url.searchParams.get('q') ?? undefined,
        archived: ctx.url.searchParams.get('archived') ?? undefined,
        page: ctx.url.searchParams.get('page') ?? undefined,
        limit: ctx.url.searchParams.get('limit') ?? undefined
      });
      sendJson(ctx.res, 200, items);
    },

    async getById(ctx) {
      const auth = requireAuthContext(ctx);
      const hrId = requireRouteParam(ctx, 'id');
      const hr = await deps.getHr.execute(auth.userId, hrId);
      sendJson(ctx.res, 200, hr);
    },

    async create(ctx) {
      const auth = requireAuthContext(ctx);
      const body = await readJsonBody<CreateHrContactInput>(ctx.req);
      const created = await deps.createHr.execute(auth.userId, body);
      sendJson(ctx.res, 201, created);
    },

    async update(ctx) {
      const auth = requireAuthContext(ctx);
      const hrId = requireRouteParam(ctx, 'id');
      const body = await readJsonBody<UpdateHrContactInput>(ctx.req);
      const updated = await deps.updateHr.execute(auth.userId, hrId, body);
      sendJson(ctx.res, 200, updated);
    },

    async setArchived(ctx) {
      const auth = requireAuthContext(ctx);
      const hrId = requireRouteParam(ctx, 'id');
      const body = await readJsonBody<UpdateHrArchiveInput>(ctx.req);
      const updated = await deps.setHrArchive.execute(auth.userId, hrId, body.archived);
      sendJson(ctx.res, 200, updated);
    }
  };
}
