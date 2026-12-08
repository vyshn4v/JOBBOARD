import type {
  LocationCityDto,
  LocationCountryDto,
  LocationStateDto
} from '@jobboard/shared';

export interface LocationCatalogPort {
  listCountries(): Promise<LocationCountryDto[]>;
  listStates(countryIso2: string): Promise<LocationStateDto[]>;
  listCities(countryIso2: string, stateIso2: string): Promise<LocationCityDto[]>;
}
