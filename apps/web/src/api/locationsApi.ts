import type {
  LocationCityDto,
  LocationCountryDto,
  LocationStateDto
} from '../types/index.js';
import { apiRequest } from './client.js';

let countriesPromise: Promise<LocationCountryDto[]> | null = null;
const statesPromises = new Map<string, Promise<LocationStateDto[]>>();
const citiesPromises = new Map<string, Promise<LocationCityDto[]>>();

export function fetchLocationCountries(): Promise<LocationCountryDto[]> {
  if (!countriesPromise) {
    countriesPromise = apiRequest<LocationCountryDto[]>('/api/locations/countries').catch((error) => {
      countriesPromise = null;
      throw error;
    });
  }
  return countriesPromise;
}

export function fetchLocationStates(countryIso2: string): Promise<LocationStateDto[]> {
  const key = countryIso2.trim().toUpperCase();
  const cached = statesPromises.get(key);
  if (cached) {
    return cached;
  }
  const request = apiRequest<LocationStateDto[]>(
    `/api/locations/countries/${encodeURIComponent(key)}/states`
  ).catch((error) => {
    statesPromises.delete(key);
    throw error;
  });
  statesPromises.set(key, request);
  return request;
}

export function fetchLocationCities(
  countryIso2: string,
  stateIso2: string
): Promise<LocationCityDto[]> {
  const normalizedCountry = countryIso2.trim().toUpperCase();
  const normalizedState = stateIso2.trim().toUpperCase();
  const key = `${normalizedCountry}:${normalizedState}`;
  const cached = citiesPromises.get(key);
  if (cached) {
    return cached;
  }
  const request = apiRequest<LocationCityDto[]>(
    `/api/locations/countries/${encodeURIComponent(normalizedCountry)}/states/${encodeURIComponent(normalizedState)}/cities`
  ).catch((error) => {
    citiesPromises.delete(key);
    throw error;
  });
  citiesPromises.set(key, request);
  return request;
}
