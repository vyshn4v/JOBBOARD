import type { CreateWebsiteInput } from '@jobboard/shared';
import type {
  CreateWebsiteUseCase,
  DeleteWebsiteUseCase,
  ListWebsitesUseCase
} from '../../../application/useCases/websites/WebsiteUseCases.js';
import { requireAuthContext, requireRouteParam, sendJson } from '../context.js';
import { readJsonBody } from '../requestBody.js';
import type { RouteHandler } from '../router.js';

export interface WebsiteControllerDependencies {
  listWebsites: ListWebsitesUseCase;
  createWebsite: CreateWebsiteUseCase;
  deleteWebsite: DeleteWebsiteUseCase;
}

export interface WebsiteController {
  list: RouteHandler;
  createForCompany: RouteHandler;
  remove: RouteHandler;
}

export function createWebsiteController(
  deps: WebsiteControllerDependencies
): WebsiteController {
  return {
    async list(ctx) {
      const auth = requireAuthContext(ctx);
      const companyId = ctx.url.searchParams.get('companyId') ?? undefined;
      const items = await deps.listWebsites.execute(auth.userId, companyId);
      sendJson(ctx.res, 200, items);
    },

    async createForCompany(ctx) {
      const auth = requireAuthContext(ctx);
      const companyId = requireRouteParam(ctx, 'id');
      const body = await readJsonBody<CreateWebsiteInput>(ctx.req);
      const created = await deps.createWebsite.execute(auth.userId, companyId, body);
      sendJson(ctx.res, 201, created);
    },

    async remove(ctx) {
      const auth = requireAuthContext(ctx);
      const websiteId = requireRouteParam(ctx, 'id');
      await deps.deleteWebsite.execute(auth.userId, websiteId);
      sendJson(ctx.res, 200, { ok: true });
    }
  };
}
