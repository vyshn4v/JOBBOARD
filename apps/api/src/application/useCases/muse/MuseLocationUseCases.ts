import type {
  LocationCityDto,
  LocationCountryDto,
  LocationStateDto,
  MuseLocationMatchDto,
  MuseLocationMatchResultDto
} from '@jobboard/shared';
import { DomainError } from '../../../domain/errors/DomainError.js';
import { normalizeOptionalText } from '../../validation/inputValidators.js';
import type {
  ListCitiesUseCase,
  ListCountriesUseCase,
  ListStatesUseCase
} from '../locations/LocationUseCases.js';

const POSITIVE_INT_PATTERN = /^\d+$/;
const DEFAULT_SEARCH_LIMIT = 50;
const MAX_SEARCH_LIMIT = 250;
const DEFAULT_MATCH_LIMIT = 10;
const MAX_MATCH_LIMIT = 20;
const REMOTE_ALIASES = new Set(['remote', 'work from home', 'wfh', 'anywhere']);

interface NamedLocationItem {
  name: string;
  iso2?: string;
}

function parseBoundedLimit(
  rawLimit: string | undefined,
  fallback: number | undefined,
  maxLimit: number
): number | undefined {
  const trimmed = normalizeOptionalText(rawLimit);
  if (!trimmed) {
    return fallback;
  }
  if (!POSITIVE_INT_PATTERN.test(trimmed)) {
    throw new DomainError('VALIDATION', `limit must be between 1 and ${maxLimit}.`);
  }
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maxLimit) {
    throw new DomainError('VALIDATION', `limit must be between 1 and ${maxLimit}.`);
  }
  return parsed;
}

function rankNamedItems<T extends NamedLocationItem>(
  items: T[],
  rawQuery: string | null | undefined,
  limit: number | undefined
): T[] {
  const query = rawQuery?.trim().toLowerCase() ?? '';
  if (!query) {
    return limit !== undefined ? items.slice(0, limit) : items;
  }

  const exact: T[] = [];
  const prefix: T[] = [];
  const substring: T[] = [];

  for (const item of items) {
    const nameLower = item.name.toLowerCase();
    const isoLower = item.iso2?.toLowerCase() ?? '';
    if (nameLower === query || (isoLower.length > 0 && isoLower === query)) {
      exact.push(item);
    } else if (nameLower.startsWith(query) || (isoLower.length > 0 && isoLower.startsWith(query))) {
      prefix.push(item);
    } else if (nameLower.includes(query) || (isoLower.length > 0 && isoLower.includes(query))) {
      substring.push(item);
    }
  }

  const ranked = [...exact, ...prefix, ...substring];
  return limit !== undefined ? ranked.slice(0, limit) : ranked;
}

function findExactNamedItem<T extends NamedLocationItem>(
  items: T[],
  rawQuery: string
): T | undefined {
  const query = rawQuery.trim().toLowerCase();
  if (!query) {
    return undefined;
  }
  return items.find(
    (item) =>
      item.name.toLowerCase() === query ||
      (item.iso2 !== undefined && item.iso2.toLowerCase() === query)
  );
}

function isRemoteAlias(value: string | null): boolean {
  if (!value) {
    return false;
  }
  return REMOTE_ALIASES.has(value.trim().toLowerCase());
}

export class SearchMuseCountriesUseCase {
  constructor(private readonly listCountries: ListCountriesUseCase) {}

  async execute(params?: {
    query?: string | undefined;
    limit?: string | undefined;
  }): Promise<LocationCountryDto[]> {
    const query = normalizeOptionalText(params?.query);
    const limit = parseBoundedLimit(
      params?.limit,
      query ? DEFAULT_SEARCH_LIMIT : undefined,
      MAX_SEARCH_LIMIT
    );
    const items = await this.listCountries.execute();
    return rankNamedItems(items, query, limit);
  }
}

export class SearchMuseStatesUseCase {
  constructor(private readonly listStates: ListStatesUseCase) {}

  async execute(
    countryIso2: string,
    params?: {
      query?: string | undefined;
      limit?: string | undefined;
    }
  ): Promise<LocationStateDto[]> {
    const query = normalizeOptionalText(params?.query);
    const limit = parseBoundedLimit(
      params?.limit,
      query ? DEFAULT_SEARCH_LIMIT : undefined,
      MAX_SEARCH_LIMIT
    );
    const items = await this.listStates.execute(countryIso2);
    return rankNamedItems(items, query, limit);
  }
}

export class SearchMuseCitiesUseCase {
  constructor(private readonly listCities: ListCitiesUseCase) {}

  async execute(
    countryIso2: string,
    stateIso2: string,
    params?: {
      query?: string | undefined;
      limit?: string | undefined;
    }
  ): Promise<LocationCityDto[]> {
    const query = normalizeOptionalText(params?.query);
    const limit = parseBoundedLimit(
      params?.limit,
      query ? DEFAULT_SEARCH_LIMIT : undefined,
      MAX_SEARCH_LIMIT
    );
    const items = await this.listCities.execute(countryIso2, stateIso2);
    return rankNamedItems(items, query, limit);
  }
}

export class MatchMuseLocationUseCase {
  constructor(
    private readonly listCountries: ListCountriesUseCase,
    private readonly listStates: ListStatesUseCase,
    private readonly listCities: ListCitiesUseCase
  ) {}

  async execute(rawQuery?: {
    q?: string | undefined;
    city?: string | undefined;
    state?: string | undefined;
    country?: string | undefined;
    limit?: string | undefined;
  }): Promise<MuseLocationMatchResultDto> {
    const q = normalizeOptionalText(rawQuery?.q);
    let city = normalizeOptionalText(rawQuery?.city);
    let state = normalizeOptionalText(rawQuery?.state);
    let country = normalizeOptionalText(rawQuery?.country);
    const limit = parseBoundedLimit(rawQuery?.limit, DEFAULT_MATCH_LIMIT, MAX_MATCH_LIMIT) ?? DEFAULT_MATCH_LIMIT;

    if (!q && !city && !state && !country) {
      throw new DomainError(
        'VALIDATION',
        'Provide at least one of q, city, state, or country.'
      );
    }

    const queryEcho = { q, city, state, country };

    if (!country && !state && (isRemoteAlias(q) || isRemoteAlias(city))) {
      return {
        query: queryEcho,
        matches: [
          {
            city: null,
            state: null,
            stateIso2: null,
            country: null,
            countryIso2: null,
            formatted: 'Remote',
            exactMatch: true
          }
        ],
        needsCountry: false,
        needsState: false,
        hint: null
      };
    }

    const countries = await this.listCountries.execute();

    let rawSingle: string | null = null;
    if (q && (!city || !state || !country)) {
      const parts = q
        .split(',')
        .map((part) => part.trim())
        .filter((part) => part.length > 0);
      if (parts.length >= 3) {
        city = city ?? parts.slice(0, -2).join(', ');
        state = state ?? parts[parts.length - 2] ?? null;
        country = country ?? parts[parts.length - 1] ?? null;
      } else if (parts.length === 2) {
        const first = parts[0] ?? null;
        const second = parts[1] ?? null;
        if (!country && second && findExactNamedItem(countries, second)) {
          city = city ?? first;
          country = second;
        } else {
          city = city ?? first;
          state = state ?? second;
        }
      } else if (parts.length === 1) {
        rawSingle = parts[0] ?? null;
      }
    }

    const countryQuery = country ?? (rawSingle && !city && !state ? rawSingle : null);
    const matchedCountry = countryQuery ? findExactNamedItem(countries, countryQuery) : undefined;

    if (!matchedCountry) {
      const countryOptions = rankNamedItems(countries, countryQuery ?? q, limit);
      return {
        query: queryEcho,
        matches: [],
        needsCountry: true,
        needsState: false,
        ...(countryOptions.length > 0 ? { countryOptions } : {}),
        hint: 'Pass country and state alongside city (for example ?city=Mumbai&state=Maharashtra&country=India) to verify the exact canonical "City, State, Country" string.'
      };
    }

    if (rawSingle && !city && !state) {
      return {
        query: queryEcho,
        matches: [
          {
            city: null,
            state: null,
            stateIso2: null,
            country: matchedCountry.name,
            countryIso2: matchedCountry.iso2,
            formatted: matchedCountry.name,
            exactMatch: true
          }
        ],
        needsCountry: false,
        needsState: false,
        hint: null
      };
    }

    const states = await this.listStates.execute(matchedCountry.iso2);

    if (!state) {
      if (city) {
        const exactStateAsCity = findExactNamedItem(states, city);
        if (exactStateAsCity) {
          return {
            query: queryEcho,
            matches: [
              {
                city: null,
                state: exactStateAsCity.name,
                stateIso2: exactStateAsCity.iso2,
                country: matchedCountry.name,
                countryIso2: matchedCountry.iso2,
                formatted: `${exactStateAsCity.name}, ${matchedCountry.name}`,
                exactMatch: true
              }
            ],
            needsCountry: false,
            needsState: false,
            hint: null
          };
        }
        return {
          query: queryEcho,
          matches: [],
          needsCountry: false,
          needsState: true,
          stateOptions: states,
          hint: `Pass state (name or iso2) from stateOptions to verify "${city}" inside ${matchedCountry.name} and format "City, State, Country".`
        };
      }

      return {
        query: queryEcho,
        matches: [
          {
            city: null,
            state: null,
            stateIso2: null,
            country: matchedCountry.name,
            countryIso2: matchedCountry.iso2,
            formatted: matchedCountry.name,
            exactMatch: true
          }
        ],
        needsCountry: false,
        needsState: false,
        hint: null
      };
    }

    const matchedState = findExactNamedItem(states, state);
    if (!matchedState) {
      const stateOptions = rankNamedItems(states, state, limit);
      return {
        query: queryEcho,
        matches: [],
        needsCountry: false,
        needsState: true,
        stateOptions: stateOptions.length > 0 ? stateOptions : states,
        hint: `Could not find state "${state}" in ${matchedCountry.name}. Pick a state from stateOptions and retry.`
      };
    }

    if (!city) {
      return {
        query: queryEcho,
        matches: [
          {
            city: null,
            state: matchedState.name,
            stateIso2: matchedState.iso2,
            country: matchedCountry.name,
            countryIso2: matchedCountry.iso2,
            formatted: `${matchedState.name}, ${matchedCountry.name}`,
            exactMatch: true
          }
        ],
        needsCountry: false,
        needsState: false,
        hint: null
      };
    }

    const cities = await this.listCities.execute(matchedCountry.iso2, matchedState.iso2);
    const rankedCities = rankNamedItems(cities, city, limit);
    const cityLower = city.toLowerCase();
    const matches: MuseLocationMatchDto[] = rankedCities.map((item) => ({
      city: item.name,
      state: matchedState.name,
      stateIso2: matchedState.iso2,
      country: matchedCountry.name,
      countryIso2: matchedCountry.iso2,
      formatted: `${item.name}, ${matchedState.name}, ${matchedCountry.name}`,
      exactMatch: item.name.toLowerCase() === cityLower
    }));

    return {
      query: queryEcho,
      matches,
      needsCountry: false,
      needsState: false,
      hint:
        matches.length === 0
          ? `No matching city found in ${matchedState.name}, ${matchedCountry.name}. Try the modern official city name (for example Bengaluru instead of Bangalore) or browse /api/muse/locations/countries/${matchedCountry.iso2}/states/${matchedState.iso2}/cities.`
          : null
    };
  }
}
