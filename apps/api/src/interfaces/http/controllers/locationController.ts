import type {
  ListCitiesUseCase,
  ListCountriesUseCase,
  ListStatesUseCase
} from '../../../application/useCases/locations/LocationUseCases.js';
import { requireAuthContext, requireRouteParam, sendJson } from '../context.js';
import type { RouteHandler } from '../router.js';

export interface LocationControllerDependencies {
  listCountries: ListCountriesUseCase;
  listStates: ListStatesUseCase;
  listCities: ListCitiesUseCase;
}

export interface LocationController {
  listCountries: RouteHandler;
  listStates: RouteHandler;
  listCities: RouteHandler;
}

export function createLocationController(
  deps: LocationControllerDependencies
): LocationController {
  return {
    async listCountries(ctx) {
      requireAuthContext(ctx);
      const countries = await deps.listCountries.execute();
      sendJson(ctx.res, 200, countries);
    },

    async listStates(ctx) {
      requireAuthContext(ctx);
      const countryIso2 = requireRouteParam(ctx, 'countryIso2');
      const states = await deps.listStates.execute(countryIso2);
      sendJson(ctx.res, 200, states);
    },

    async listCities(ctx) {
      requireAuthContext(ctx);
      const countryIso2 = requireRouteParam(ctx, 'countryIso2');
      const stateIso2 = requireRouteParam(ctx, 'stateIso2');
      const cities = await deps.listCities.execute(countryIso2, stateIso2);
      sendJson(ctx.res, 200, cities);
    }
  };
}
