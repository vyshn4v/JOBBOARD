import type {
  LocationCityDto,
  LocationCountryDto,
  LocationStateDto
} from '@jobboard/shared';
import { DomainError } from '../../../domain/errors/DomainError.js';
import type { CachePort } from '../../../domain/services/CachePort.js';
import type { LocationCatalogPort } from '../../../domain/services/LocationCatalogPort.js';
import {
  CACHE_TTLS,
  cacheKeys,
  cacheScopes,
  getOrSetCache
} from '../../cache/cacheKeys.js';

const ISO_CODE_PATTERN = /^[A-Za-z0-9-]{1,10}$/;

function normalizeIsoCode(rawValue: string, label: string): string {
  const normalized = rawValue.trim().toUpperCase();
  if (!ISO_CODE_PATTERN.test(normalized)) {
    throw new DomainError('VALIDATION', `Invalid ${label} code.`);
  }
  return normalized;
}

export class ListCountriesUseCase {
  constructor(
    private readonly catalog: LocationCatalogPort,
    private readonly cache?: CachePort
  ) {}

  async execute(): Promise<LocationCountryDto[]> {
    return getOrSetCache(
      this.cache,
      cacheKeys.locationsCountries(),
      {
        ttlSeconds: CACHE_TTLS.locations,
        scopes: [cacheScopes.locations]
      },
      () => this.catalog.listCountries()
    );
  }
}

export class ListStatesUseCase {
  constructor(
    private readonly catalog: LocationCatalogPort,
    private readonly cache?: CachePort
  ) {}

  async execute(countryIso2: string): Promise<LocationStateDto[]> {
    const country = normalizeIsoCode(countryIso2, 'country');
    return getOrSetCache(
      this.cache,
      cacheKeys.locationsStates(country),
      {
        ttlSeconds: CACHE_TTLS.locations,
        scopes: [cacheScopes.locations]
      },
      () => this.catalog.listStates(country)
    );
  }
}

export class ListCitiesUseCase {
  constructor(
    private readonly catalog: LocationCatalogPort,
    private readonly cache?: CachePort
  ) {}

  async execute(countryIso2: string, stateIso2: string): Promise<LocationCityDto[]> {
    const country = normalizeIsoCode(countryIso2, 'country');
    const state = normalizeIsoCode(stateIso2, 'state');
    return getOrSetCache(
      this.cache,
      cacheKeys.locationsCities(country, state),
      {
        ttlSeconds: CACHE_TTLS.locations,
        scopes: [cacheScopes.locations]
      },
      () => this.catalog.listCities(country, state)
    );
  }
}
