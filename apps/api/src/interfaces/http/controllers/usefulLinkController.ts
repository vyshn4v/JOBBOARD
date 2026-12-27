import type { CreateUsefulLinkInput, UpdateUsefulLinkInput } from '@jobboard/shared';
import type {
  CreateUsefulLinkUseCase,
  DeleteUsefulLinkUseCase,
  ListUsefulLinksUseCase,
  UpdateUsefulLinkUseCase
} from '../../../application/useCases/usefulLinks/UsefulLinkUseCases.js';
import { requireAuthContext, requireRouteParam, sendJson } from '../context.js';
import { readJsonBody } from '../requestBody.js';
import type { RouteHandler } from '../router.js';

export interface UsefulLinkControllerDependencies {
  listLinks: ListUsefulLinksUseCase;
  createLink: CreateUsefulLinkUseCase;
  updateLink: UpdateUsefulLinkUseCase;
  deleteLink: DeleteUsefulLinkUseCase;
}

export interface UsefulLinkController {
  list: RouteHandler;
  create: RouteHandler;
  update: RouteHandler;
  remove: RouteHandler;
}

export function createUsefulLinkController(
  deps: UsefulLinkControllerDependencies
): UsefulLinkController {
  return {
    async list(ctx) {
      const auth = requireAuthContext(ctx);
      const result = await deps.listLinks.execute(auth.userId, {
        query: ctx.url.searchParams.get('q') ?? undefined,
        readStatus: ctx.url.searchParams.get('readStatus') ?? undefined,
        sort: ctx.url.searchParams.get('sort') ?? undefined,
        page: ctx.url.searchParams.get('page') ?? undefined,
        limit: ctx.url.searchParams.get('limit') ?? undefined
      });
      sendJson(ctx.res, 200, result);
    },

    async create(ctx) {
      const auth = requireAuthContext(ctx);
      const body = await readJsonBody<CreateUsefulLinkInput>(ctx.req);
      const created = await deps.createLink.execute(auth.userId, body);
      sendJson(ctx.res, 201, created);
    },

    async update(ctx) {
      const auth = requireAuthContext(ctx);
      const linkId = requireRouteParam(ctx, 'id');
      const body = await readJsonBody<UpdateUsefulLinkInput>(ctx.req);
      const updated = await deps.updateLink.execute(auth.userId, linkId, body);
      sendJson(ctx.res, 200, updated);
    },

    async remove(ctx) {
      const auth = requireAuthContext(ctx);
      const linkId = requireRouteParam(ctx, 'id');
      await deps.deleteLink.execute(auth.userId, linkId);
      sendJson(ctx.res, 200, { ok: true });
    }
  };
}
