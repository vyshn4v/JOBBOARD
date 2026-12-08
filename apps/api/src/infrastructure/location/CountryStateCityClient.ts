import type {
  LocationCityDto,
  LocationCountryDto,
  LocationStateDto
} from '@jobboard/shared';
import { DomainError } from '../../domain/errors/DomainError.js';
import type { LocationCatalogPort } from '../../domain/services/LocationCatalogPort.js';

const CSC_BASE_URL = 'https://api.countrystatecity.in/v1';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_SUBCACHE_ENTRIES = 50;
const REQUEST_TIMEOUT_MS = 10_000;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

interface RawIsoLocationPayload {
  name?: unknown;
  iso2?: unknown;
}

interface RawCityPayload {
  name?: unknown;
}

function readBoundedCache<T>(cache: Map<string, CacheEntry<T>>, key: string): T | null {
  const entry = cache.get(key);
  if (!entry) {
    return null;
  }
  if (entry.expiresAt <= Date.now()) {
    cache.delete(key);
    return null;
  }
  cache.delete(key);
  cache.set(key, entry);
  return entry.value;
}

function writeBoundedCache<T>(
  cache: Map<string, CacheEntry<T>>,
  key: string,
  value: T
): void {
  if (cache.has(key)) {
    cache.delete(key);
  } else if (cache.size >= MAX_SUBCACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) {
      cache.delete(oldestKey);
    }
  }
  cache.set(key, {
    value,
    expiresAt: Date.now() + CACHE_TTL_MS
  });
}

function mapIsoItems(
  rows: RawIsoLocationPayload[]
): Array<{ name: string; iso2: string }> {
  const seen = new Set<string>();
  const items: Array<{ name: string; iso2: string }> = [];
  for (const row of rows) {
    if (typeof row.name !== 'string' || typeof row.iso2 !== 'string') {
      continue;
    }
    const name = row.name.trim();
    const iso2 = row.iso2.trim().toUpperCase();
    if (!name || !iso2 || seen.has(iso2)) {
      continue;
    }
    seen.add(iso2);
    items.push({ name, iso2 });
  }
  return items.sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

function mapCityItems(rows: RawCityPayload[]): LocationCityDto[] {
  const seen = new Set<string>();
  const items: LocationCityDto[] = [];
  for (const row of rows) {
    if (typeof row.name !== 'string') {
      continue;
    }
    const name = row.name.trim();
    if (!name || seen.has(name)) {
      continue;
    }
    seen.add(name);
    items.push({ name });
  }
  return items.sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

export class CountryStateCityClient implements LocationCatalogPort {
  private countriesCache: CacheEntry<LocationCountryDto[]> | null = null;
  private readonly statesCache = new Map<string, CacheEntry<LocationStateDto[]>>();
  private readonly citiesCache = new Map<string, CacheEntry<LocationCityDto[]>>();

  constructor(
    private readonly apiKey: string,
    private readonly fetchFn: typeof fetch = globalThis.fetch
  ) {}

  private requireApiKey(): string {
    const trimmed = this.apiKey.trim();
    if (trimmed.length === 0) {
      throw new DomainError('EXTERNAL_SERVICE', 'COUNTRY_STATE_CITY_API_KEY is not configured.');
    }
    return trimmed;
  }

  private async fetchArray<T>(relativePath: string): Promise<T[]> {
    const key = this.requireApiKey();
    let response: Response;
    try {
      response = await this.fetchFn(`${CSC_BASE_URL}${relativePath}`, {
        method: 'GET',
        headers: {
          'X-CSCAPI-KEY': key,
          Accept: 'application/json'
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
      });
    } catch {
      throw new DomainError('EXTERNAL_SERVICE', 'Unable to reach CountryStateCity API.');
    }

    if (response.status === 401 || response.status === 403) {
      throw new DomainError('EXTERNAL_SERVICE', 'CountryStateCity API key is invalid or unauthorized.');
    }
    if (response.status === 404) {
      throw new DomainError('NOT_FOUND', 'Requested location data was not found.');
    }
    if (response.status === 429) {
      throw new DomainError('EXTERNAL_SERVICE', 'CountryStateCity API rate limit exceeded.');
    }
    if (!response.ok) {
      throw new DomainError('EXTERNAL_SERVICE', `CountryStateCity API failed with status ${response.status}.`);
    }

    const payload = (await response.json().catch(() => null)) as unknown;
    if (!Array.isArray(payload)) {
      throw new DomainError('EXTERNAL_SERVICE', 'Unexpected response format from CountryStateCity API.');
    }
    return payload as T[];
  }

  async listCountries(): Promise<LocationCountryDto[]> {
    if (this.countriesCache && this.countriesCache.expiresAt > Date.now()) {
      return this.countriesCache.value;
    }
    const raw = await this.fetchArray<RawIsoLocationPayload>('/countries');
    const countries = mapIsoItems(raw);
    this.countriesCache = {
      value: countries,
      expiresAt: Date.now() + CACHE_TTL_MS
    };
    return countries;
  }

  async listStates(countryIso2: string): Promise<LocationStateDto[]> {
    const cached = readBoundedCache(this.statesCache, countryIso2);
    if (cached) {
      return cached;
    }
    const raw = await this.fetchArray<RawIsoLocationPayload>(
      `/countries/${encodeURIComponent(countryIso2)}/states`
    );
    const states = mapIsoItems(raw);
    writeBoundedCache(this.statesCache, countryIso2, states);
    return states;
  }

  async listCities(countryIso2: string, stateIso2: string): Promise<LocationCityDto[]> {
    const cacheKey = `${countryIso2}:${stateIso2}`;
    const cached = readBoundedCache(this.citiesCache, cacheKey);
    if (cached) {
      return cached;
    }
    const raw = await this.fetchArray<RawCityPayload>(
      `/countries/${encodeURIComponent(countryIso2)}/states/${encodeURIComponent(stateIso2)}/cities`
    );
    const cities = mapCityItems(raw);
    writeBoundedCache(this.citiesCache, cacheKey, cities);
    return cities;
  }
}
