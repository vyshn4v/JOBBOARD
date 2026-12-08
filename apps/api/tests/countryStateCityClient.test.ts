import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ListCitiesUseCase,
  ListCountriesUseCase,
  ListStatesUseCase
} from '../src/application/useCases/locations/LocationUseCases.js';
import type { AuthSession } from '../src/domain/entities/AuthSession.js';
import type { User } from '../src/domain/entities/User.js';
import { DomainError } from '../src/domain/errors/DomainError.js';
import type { AuthSessionRepository } from '../src/domain/repositories/AuthSessionRepository.js';
import type { UserRepository } from '../src/domain/repositories/UserRepository.js';
import type { LocationCatalogPort } from '../src/domain/services/LocationCatalogPort.js';
import type { AppEnv } from '../src/infrastructure/config/env.js';
import { CountryStateCityClient } from '../src/infrastructure/location/CountryStateCityClient.js';
import { AesGcmCipher } from '../src/infrastructure/security/AesGcmCipher.js';
import { CookieSigner } from '../src/infrastructure/security/CookieSigner.js';
import { createAppServer } from '../src/interfaces/http/server.js';

test('CountryStateCityClient sends X-CSCAPI-KEY, sorts, deduplicates, and caches results', async () => {
  const calls: Array<{ url: string; apiKey: string | null }> = [];
  const fakeFetch: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const headers = new Headers(init?.headers);
    calls.push({ url, apiKey: headers.get('X-CSCAPI-KEY') });

    if (url.endsWith('/countries')) {
      return new Response(
        JSON.stringify([
          { name: 'United States', iso2: 'us' },
          { name: 'India', iso2: 'in' },
          { name: 'India Duplicate', iso2: 'IN' }
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.endsWith('/countries/IN/states')) {
      return new Response(
        JSON.stringify([
          { name: 'Maharashtra', iso2: 'mh' },
          { name: 'Karnataka', iso2: 'ka' }
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(
      JSON.stringify([
        { name: 'Mysuru' },
        { name: 'Bengaluru' },
        { name: 'Bengaluru' }
      ]),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };

  const client = new CountryStateCityClient('secret-csc-key', fakeFetch);

  const countries1 = await client.listCountries();
  const countries2 = await client.listCountries();
  assert.deepEqual(countries1, [
    { name: 'India', iso2: 'IN' },
    { name: 'United States', iso2: 'US' }
  ]);
  assert.deepEqual(countries2, countries1);

  const states1 = await client.listStates('IN');
  const states2 = await client.listStates('IN');
  assert.deepEqual(states1, [
    { name: 'Karnataka', iso2: 'KA' },
    { name: 'Maharashtra', iso2: 'MH' }
  ]);
  assert.deepEqual(states2, states1);

  const cities1 = await client.listCities('IN', 'KA');
  const cities2 = await client.listCities('IN', 'KA');
  assert.deepEqual(cities1, [{ name: 'Bengaluru' }, { name: 'Mysuru' }]);
  assert.deepEqual(cities2, cities1);

  assert.equal(calls.length, 3);
  assert.ok(calls.every((call) => call.apiKey === 'secret-csc-key'));
});

test('CountryStateCityClient maps missing API key and upstream HTTP errors to DomainError', async () => {
  const unconfigured = new CountryStateCityClient('');
  await assert.rejects(
    () => unconfigured.listCountries(),
    (error: unknown) =>
      error instanceof DomainError && error.code === 'EXTERNAL_SERVICE'
  );

  const unauthorizedClient = new CountryStateCityClient('bad-key', async () =>
    new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 })
  );
  await assert.rejects(
    () => unauthorizedClient.listCountries(),
    (error: unknown) =>
      error instanceof DomainError && error.code === 'EXTERNAL_SERVICE'
  );

  const notFoundClient = new CountryStateCityClient('good-key', async () =>
    new Response(JSON.stringify({ error: 'Not found' }), { status: 404 })
  );
  await assert.rejects(
    () => notFoundClient.listStates('ZZ'),
    (error: unknown) =>
      error instanceof DomainError && error.code === 'NOT_FOUND'
  );
});

test('Location use cases normalize and validate ISO codes', async () => {
  const seen: string[] = [];
  const stubCatalog: LocationCatalogPort = {
    listCountries: async () => [{ name: 'India', iso2: 'IN' }],
    listStates: async (countryIso2) => {
      seen.push(`states:${countryIso2}`);
      return [{ name: 'Karnataka', iso2: 'KA' }];
    },
    listCities: async (countryIso2, stateIso2) => {
      seen.push(`cities:${countryIso2}:${stateIso2}`);
      return [{ name: 'Bengaluru' }];
    }
  };

  assert.deepEqual(await new ListCountriesUseCase(stubCatalog).execute(), [
    { name: 'India', iso2: 'IN' }
  ]);
  assert.deepEqual(await new ListStatesUseCase(stubCatalog).execute(' in '), [
    { name: 'Karnataka', iso2: 'KA' }
  ]);
  assert.deepEqual(await new ListCitiesUseCase(stubCatalog).execute('in', 'ka'), [
    { name: 'Bengaluru' }
  ]);
  assert.deepEqual(seen, ['states:IN', 'cities:IN:KA']);

  await assert.rejects(
    () => new ListStatesUseCase(stubCatalog).execute('../bad'),
    (error: unknown) => error instanceof DomainError && error.code === 'VALIDATION'
  );
});

test('Location HTTP endpoints require auth and serve countries, states, and cities', async () => {
  const env: AppEnv = {
    port: 0,
    nodeEnv: 'development',
    appOrigin: 'http://localhost:4000',
    databaseUrl: '',
    allowedGoogleEmail: 'vyshnavpcnaravoor@gmail.com',
    googleClientId: 'mock-client',
    googleClientSecret: 'mock-secret',
    googleRedirectUri: 'http://localhost:4000/api/auth/google/callback',
    googleDriveFolderId: '',
    countryStateCityApiKey: 'test-key',
    sessionSecret: 'location-http-test-secret-key-12345'
  };

  const cipher = new AesGcmCipher(env.sessionSecret);
  const signer = new CookieSigner(env.sessionSecret);
  const user: User = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'vyshnavpcnaravoor@gmail.com',
    fullName: 'Vyshnav P C',
    avatarUrl: null,
    driveFolderId: null,
    createdAt: new Date(),
    updatedAt: new Date()
  };
  const session: AuthSession = {
    id: '22222222-2222-4222-8222-222222222222',
    userId: user.id,
    encryptedAccessToken: cipher.encrypt('access'),
    encryptedRefreshToken: cipher.encrypt('refresh'),
    accessTokenExpiresAt: new Date(Date.now() + 3600_000),
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + 86_400_000)
  };

  const users: UserRepository = {
    findById: async (id) => (id === user.id ? user : null),
    findByEmail: async () => user,
    upsertByEmail: async () => user,
    updateDriveFolderId: async () => {}
  };
  const authSessions: AuthSessionRepository = {
    create: async () => session,
    findActiveById: async (id) => (id === session.id ? session : null),
    updateAccessToken: async () => {},
    deleteById: async () => {}
  };
  const locationCatalog: LocationCatalogPort = {
    listCountries: async () => [{ name: 'India', iso2: 'IN' }],
    listStates: async () => [{ name: 'Karnataka', iso2: 'KA' }],
    listCities: async () => [{ name: 'Bengaluru' }]
  };

  const server = createAppServer({
    env,
    pool: null,
    databaseHealth: { checkConnectivity: async () => 'connected' },
    users,
    authSessions,
    locationCatalog
  });
  const cookie = `jobboard_sid=${encodeURIComponent(signer.sign(session.id))}`;

  await new Promise<void>((resolve) => server.listen(0, resolve));
  try {
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const baseUrl = `http://127.0.0.1:${address.port}`;

    const unauth = await fetch(`${baseUrl}/api/locations/countries`);
    assert.equal(unauth.status, 401);

    const countriesRes = await fetch(`${baseUrl}/api/locations/countries`, {
      headers: { Cookie: cookie }
    });
    assert.equal(countriesRes.status, 200);
    assert.deepEqual(await countriesRes.json(), [{ name: 'India', iso2: 'IN' }]);

    const statesRes = await fetch(`${baseUrl}/api/locations/countries/in/states`, {
      headers: { Cookie: cookie }
    });
    assert.equal(statesRes.status, 200);
    assert.deepEqual(await statesRes.json(), [{ name: 'Karnataka', iso2: 'KA' }]);

    const citiesRes = await fetch(`${baseUrl}/api/locations/countries/in/states/ka/cities`, {
      headers: { Cookie: cookie }
    });
    assert.equal(citiesRes.status, 200);
    assert.deepEqual(await citiesRes.json(), [{ name: 'Bengaluru' }]);

    const badIsoRes = await fetch(`${baseUrl}/api/locations/countries/invalid$code/states`, {
      headers: { Cookie: cookie }
    });
    assert.equal(badIsoRes.status, 400);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
