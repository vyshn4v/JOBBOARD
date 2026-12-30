import type {
  CreateJobApplicationInput,
  UpdateDraftJobApplicationInput
} from '@jobboard/shared';
import type {
  CreateJobApplicationUseCase,
  ListJobApplicationsUseCase,
  UpdateDraftJobApplicationUseCase
} from '../../../application/useCases/jobs/JobApplicationUseCases.js';
import type {
  MatchMuseLocationUseCase,
  SearchMuseCitiesUseCase,
  SearchMuseCountriesUseCase,
  SearchMuseStatesUseCase
} from '../../../application/useCases/muse/MuseLocationUseCases.js';
import type {
  GetMuseDraftDetailUseCase,
  MuseLookupUseCase
} from '../../../application/useCases/muse/MuseUseCases.js';
import { requireAuthContext, requireRouteParam, sendJson } from '../context.js';
import { readJsonBody } from '../requestBody.js';
import type { RouteHandler } from '../router.js';

export interface MuseControllerDependencies {
  lookup: MuseLookupUseCase;
  listJobs: ListJobApplicationsUseCase;
  getDraftDetail: GetMuseDraftDetailUseCase;
  createJob: CreateJobApplicationUseCase;
  updateDraft: UpdateDraftJobApplicationUseCase;
  matchLocation: MatchMuseLocationUseCase;
  searchCountries: SearchMuseCountriesUseCase;
  searchStates: SearchMuseStatesUseCase;
  searchCities: SearchMuseCitiesUseCase;
}

export interface MuseController {
  lookup: RouteHandler;
  listDrafts: RouteHandler;
  getDraft: RouteHandler;
  createDraft: RouteHandler;
  updateDraft: RouteHandler;
  matchLocation: RouteHandler;
  listCountries: RouteHandler;
  listStates: RouteHandler;
  listCities: RouteHandler;
}

export function createMuseController(deps: MuseControllerDependencies): MuseController {
  return {
    async lookup(ctx) {
      const auth = requireAuthContext(ctx);
      const result = await deps.lookup.execute(auth.userId, {
        q: ctx.url.searchParams.get('q') ?? undefined,
        companyName: ctx.url.searchParams.get('companyName') ?? undefined,
        websiteUrl: ctx.url.searchParams.get('websiteUrl') ?? undefined,
        hrName: ctx.url.searchParams.get('hrName') ?? undefined,
        hrEmail: ctx.url.searchParams.get('hrEmail') ?? undefined,
        hrPhone: ctx.url.searchParams.get('hrPhone') ?? undefined,
        jobTitle: ctx.url.searchParams.get('jobTitle') ?? undefined,
        jobUrl: ctx.url.searchParams.get('jobUrl') ?? undefined,
        externalRef: ctx.url.searchParams.get('externalRef') ?? undefined,
        limit: ctx.url.searchParams.get('limit') ?? undefined
      });
      sendJson(ctx.res, 200, result);
    },

    async listDrafts(ctx) {
      const auth = requireAuthContext(ctx);
      const items = await deps.listJobs.execute(auth.userId, {
        draft: 'true',
        archived: 'false',
        status: ctx.url.searchParams.get('status') ?? undefined,
        companyId: ctx.url.searchParams.get('companyId') ?? undefined,
        query: ctx.url.searchParams.get('q') ?? undefined,
        sort: ctx.url.searchParams.get('sort') ?? undefined,
        page: ctx.url.searchParams.get('page') ?? undefined,
        limit: ctx.url.searchParams.get('limit') ?? undefined
      });
      sendJson(ctx.res, 200, items);
    },

    async getDraft(ctx) {
      const auth = requireAuthContext(ctx);
      const draftId = requireRouteParam(ctx, 'id');
      const detail = await deps.getDraftDetail.execute(auth.userId, draftId);
      sendJson(ctx.res, 200, detail);
    },

    async createDraft(ctx) {
      const auth = requireAuthContext(ctx);
      const body = await readJsonBody<CreateJobApplicationInput>(ctx.req);
      const created = await deps.createJob.execute(auth.userId, auth.sessionId, body, {
        forceDraft: true,
        source: 'muse',
        allowDriveVerification: auth.authMethod !== 'muse_api_key'
      });
      sendJson(ctx.res, 201, created);
    },

    async updateDraft(ctx) {
      const auth = requireAuthContext(ctx);
      const draftId = requireRouteParam(ctx, 'id');
      const body = await readJsonBody<UpdateDraftJobApplicationInput>(ctx.req);
      const updated = await deps.updateDraft.execute(auth.userId, auth.sessionId, draftId, body, {
        allowDriveVerification: auth.authMethod !== 'muse_api_key'
      });
      sendJson(ctx.res, 200, updated);
    },

    async matchLocation(ctx) {
      requireAuthContext(ctx);
      const result = await deps.matchLocation.execute({
        q: ctx.url.searchParams.get('q') ?? undefined,
        city: ctx.url.searchParams.get('city') ?? undefined,
        state: ctx.url.searchParams.get('state') ?? undefined,
        country: ctx.url.searchParams.get('country') ?? undefined,
        limit: ctx.url.searchParams.get('limit') ?? undefined
      });
      sendJson(ctx.res, 200, result);
    },

    async listCountries(ctx) {
      requireAuthContext(ctx);
      const countries = await deps.searchCountries.execute({
        query: ctx.url.searchParams.get('q') ?? undefined,
        limit: ctx.url.searchParams.get('limit') ?? undefined
      });
      sendJson(ctx.res, 200, countries);
    },

    async listStates(ctx) {
      requireAuthContext(ctx);
      const countryIso2 = requireRouteParam(ctx, 'countryIso2');
      const states = await deps.searchStates.execute(countryIso2, {
        query: ctx.url.searchParams.get('q') ?? undefined,
        limit: ctx.url.searchParams.get('limit') ?? undefined
      });
      sendJson(ctx.res, 200, states);
    },

    async listCities(ctx) {
      requireAuthContext(ctx);
      const countryIso2 = requireRouteParam(ctx, 'countryIso2');
      const stateIso2 = requireRouteParam(ctx, 'stateIso2');
      const cities = await deps.searchCities.execute(countryIso2, stateIso2, {
        query: ctx.url.searchParams.get('q') ?? undefined,
        limit: ctx.url.searchParams.get('limit') ?? undefined
      });
      sendJson(ctx.res, 200, cities);
    }
  };
}
