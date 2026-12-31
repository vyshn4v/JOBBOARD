import type {
  CreateCompanyInput,
  UpdateCompanyArchiveInput,
  UpdateCompanyInput
} from '@jobboard/shared';
import type {
  CreateCompanyUseCase,
  GetCompanyUseCase,
  ListCompaniesUseCase,
  SetCompanyArchiveUseCase,
  UpdateCompanyUseCase
} from '../../../application/useCases/companies/CompanyUseCases.js';
import { requireAuthContext, requireRouteParam, sendJson } from '../context.js';
import { readJsonBody } from '../requestBody.js';
import type { RouteHandler } from '../router.js';

export interface CompanyControllerDependencies {
  listCompanies: ListCompaniesUseCase;
  getCompany: GetCompanyUseCase;
  createCompany: CreateCompanyUseCase;
  updateCompany: UpdateCompanyUseCase;
  setCompanyArchive: SetCompanyArchiveUseCase;
}

export interface CompanyController {
  list: RouteHandler;
  getById: RouteHandler;
  create: RouteHandler;
  update: RouteHandler;
  setArchived: RouteHandler;
}

export function createCompanyController(
  deps: CompanyControllerDependencies
): CompanyController {
  return {
    async list(ctx) {
      const auth = requireAuthContext(ctx);
      const items = await deps.listCompanies.execute(auth.userId, {
        query: ctx.url.searchParams.get('q') ?? undefined,
        archived: ctx.url.searchParams.get('archived') ?? undefined,
        cautious: ctx.url.searchParams.get('cautious') ?? undefined,
        hasApplications: ctx.url.searchParams.get('hasApplications') ?? undefined,
        sort: ctx.url.searchParams.get('sort') ?? undefined,
        page: ctx.url.searchParams.get('page') ?? undefined,
        limit: ctx.url.searchParams.get('limit') ?? undefined
      });
      sendJson(ctx.res, 200, items);
    },

    async getById(ctx) {
      const auth = requireAuthContext(ctx);
      const companyId = requireRouteParam(ctx, 'id');
      const company = await deps.getCompany.execute(auth.userId, companyId);
      sendJson(ctx.res, 200, company);
    },

    async create(ctx) {
      const auth = requireAuthContext(ctx);
      const body = await readJsonBody<CreateCompanyInput>(ctx.req);
      const created = await deps.createCompany.execute(auth.userId, body);
      sendJson(ctx.res, 201, created);
    },

    async update(ctx) {
      const auth = requireAuthContext(ctx);
      const companyId = requireRouteParam(ctx, 'id');
      const body = await readJsonBody<UpdateCompanyInput>(ctx.req);
      const updated = await deps.updateCompany.execute(auth.userId, companyId, body);
      sendJson(ctx.res, 200, updated);
    },

    async setArchived(ctx) {
      const auth = requireAuthContext(ctx);
      const companyId = requireRouteParam(ctx, 'id');
      const body = await readJsonBody<UpdateCompanyArchiveInput>(ctx.req);
      const updated = await deps.setCompanyArchive.execute(auth.userId, companyId, body.archived);
      sendJson(ctx.res, 200, updated);
    }
  };
}
