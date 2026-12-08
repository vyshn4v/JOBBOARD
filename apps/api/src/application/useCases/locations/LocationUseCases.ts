import type {
  LocationCityDto,
  LocationCountryDto,
  LocationStateDto
} from '@jobboard/shared';
import { DomainError } from '../../../domain/errors/DomainError.js';
import type { LocationCatalogPort } from '../../../domain/services/LocationCatalogPort.js';

const ISO_CODE_PATTERN = /^[A-Za-z0-9-]{1,10}$/;

function normalizeIsoCode(rawValue: string, label: string): string {
  const normalized = rawValue.trim().toUpperCase();
  if (!ISO_CODE_PATTERN.test(normalized)) {
    throw new DomainError('VALIDATION', `Invalid ${label} code.`);
  }
  return normalized;
}

export class ListCountriesUseCase {
  constructor(private readonly catalog: LocationCatalogPort) {}

  async execute(): Promise<LocationCountryDto[]> {
    return this.catalog.listCountries();
  }
}

export class ListStatesUseCase {
  constructor(private readonly catalog: LocationCatalogPort) {}

  async execute(countryIso2: string): Promise<LocationStateDto[]> {
    return this.catalog.listStates(normalizeIsoCode(countryIso2, 'country'));
  }
}

export class ListCitiesUseCase {
  constructor(private readonly catalog: LocationCatalogPort) {}

  async execute(countryIso2: string, stateIso2: string): Promise<LocationCityDto[]> {
    return this.catalog.listCities(
      normalizeIsoCode(countryIso2, 'country'),
      normalizeIsoCode(stateIso2, 'state')
    );
  }
}
