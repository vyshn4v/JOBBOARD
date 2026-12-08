import test from 'node:test';
import assert from 'node:assert/strict';
import { DomainError } from '../src/domain/errors/DomainError.js';
import { GoogleOAuthClient } from '../src/infrastructure/google/GoogleOAuthClient.js';

test('GoogleOAuthClient builds PKCE authorization URL with Drive file scope', () => {
  const client = new GoogleOAuthClient({
    clientId: 'test-client-id',
    clientSecret: 'test-client-secret',
    redirectUri: 'http://localhost:4000/api/auth/google/callback'
  });

  const rawUrl = client.buildAuthorizationUrl('csrf-state-123', 'pkce-challenge-xyz');
  const parsed = new URL(rawUrl);

  assert.equal(parsed.origin, 'https://accounts.google.com');
  assert.equal(parsed.pathname, '/o/oauth2/v2/auth');
  assert.equal(parsed.searchParams.get('client_id'), 'test-client-id');
  assert.equal(
    parsed.searchParams.get('redirect_uri'),
    'http://localhost:4000/api/auth/google/callback'
  );
  assert.equal(parsed.searchParams.get('response_type'), 'code');
  assert.equal(parsed.searchParams.get('access_type'), 'offline');
  assert.equal(parsed.searchParams.get('prompt'), null);
  assert.equal(parsed.searchParams.get('state'), 'csrf-state-123');
  assert.equal(parsed.searchParams.get('code_challenge'), 'pkce-challenge-xyz');
  assert.equal(parsed.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(
    parsed.searchParams.get('scope'),
    'openid email profile https://www.googleapis.com/auth/drive.file'
  );

  const forcedUrl = new URL(
    client.buildAuthorizationUrl('csrf-state-123', 'pkce-challenge-xyz', true)
  );
  assert.equal(forcedUrl.searchParams.get('prompt'), 'consent');

  const preExistingFolderClient = new GoogleOAuthClient({
    clientId: 'test-client-id',
    clientSecret: 'test-client-secret',
    redirectUri: 'http://localhost:4000/api/auth/google/callback',
    driveScope: 'https://www.googleapis.com/auth/drive'
  });
  const driveUrl = new URL(
    preExistingFolderClient.buildAuthorizationUrl('csrf-state-123', 'pkce-challenge-xyz')
  );
  assert.equal(
    driveUrl.searchParams.get('scope'),
    'openid email profile https://www.googleapis.com/auth/drive'
  );
});

test('GoogleOAuthClient exchanges authorization code and fetches user profile', async () => {
  const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
  const fakeFetch: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    calls.push({ url, init });

    if (url.includes('oauth2.googleapis.com/token')) {
      return new Response(
        JSON.stringify({
          access_token: 'google-access-123',
          refresh_token: 'google-refresh-456',
          expires_in: 3599
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({
        email: 'vyshnavpcnaravoor@gmail.com',
        email_verified: true,
        name: 'Vyshnav P C',
        picture: 'https://lh3.googleusercontent.com/avatar'
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };

  const client = new GoogleOAuthClient(
    {
      clientId: 'client-id',
      clientSecret: 'client-secret',
      redirectUri: 'http://localhost:4000/api/auth/google/callback'
    },
    fakeFetch
  );

  const tokens = await client.exchangeCode('code-abc', 'verifier-xyz');
  assert.equal(tokens.accessToken, 'google-access-123');
  assert.equal(tokens.refreshToken, 'google-refresh-456');
  assert.equal(tokens.expiresInSeconds, 3599);

  const profile = await client.fetchUserProfile(tokens.accessToken);
  assert.equal(profile.email, 'vyshnavpcnaravoor@gmail.com');
  assert.equal(profile.emailVerified, true);
  assert.equal(profile.name, 'Vyshnav P C');
  assert.equal(calls.length, 2);
});

test('GoogleOAuthClient maps expired refresh token response to UNAUTHORIZED', async () => {
  const fakeFetch: typeof fetch = async () =>
    new Response(JSON.stringify({ error: 'invalid_grant' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });

  const client = new GoogleOAuthClient(
    {
      clientId: 'client-id',
      clientSecret: 'client-secret',
      redirectUri: 'http://localhost:4000/api/auth/google/callback'
    },
    fakeFetch
  );

  await assert.rejects(
    () => client.refreshAccessToken('revoked-refresh-token'),
    (error) => error instanceof DomainError && error.code === 'UNAUTHORIZED'
  );
});
