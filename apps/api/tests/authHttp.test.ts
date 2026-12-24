import { createHash, randomBytes } from 'node:crypto';
import http from 'node:http';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ValidateSessionUseCase } from '../src/application/useCases/auth/ValidateSessionUseCase.js';
import type { AuthSession } from '../src/domain/entities/AuthSession.js';
import type { User } from '../src/domain/entities/User.js';
import type {
  AuthSessionRepository,
  CreateAuthSessionParams
} from '../src/domain/repositories/AuthSessionRepository.js';
import type { UpsertUserParams, UserRepository } from '../src/domain/repositories/UserRepository.js';
import type { GoogleOAuthPort } from '../src/domain/services/GoogleOAuthPort.js';
import type { AppEnv } from '../src/infrastructure/config/env.js';
import { CookieSigner } from '../src/infrastructure/security/CookieSigner.js';
import { sendJson, type HttpContext } from '../src/interfaces/http/context.js';
import { createRequireAuth } from '../src/interfaces/http/middleware/requireAuth.js';
import { HttpRouter } from '../src/interfaces/http/router.js';
import { createAppServer } from '../src/interfaces/http/server.js';

function extractCookiePairs(setCookieHeaders: string[]): Record<string, string> {
  const jar: Record<string, string> = {};
  for (const header of setCookieHeaders) {
    const firstSegment = header.split(';')[0] ?? '';
    const equalsIdx = firstSegment.indexOf('=');
    if (equalsIdx > 0) {
      const key = firstSegment.slice(0, equalsIdx).trim();
      const val = firstSegment.slice(equalsIdx + 1).trim();
      jar[key] = decodeURIComponent(val);
    }
  }
  return jar;
}

function createInMemoryHarness(emailToReturn: string) {
  const usersMap = new Map<string, User>();
  const sessionsMap = new Map<string, AuthSession>();

  const env: AppEnv = {
    port: 0,
    nodeEnv: 'development',
    appOrigin: 'http://localhost:4000',
    databaseUrl: '',
    allowedGoogleEmail: 'vyshnavpcnaravoor@gmail.com',
    googleClientId: 'mock-client-id',
    googleClientSecret: 'mock-client-secret',
    googleRedirectUri: 'http://localhost:4000/api/auth/google/callback',
    googleDriveFolderId: '',
    sessionSecret: 'test-session-secret-64-chars-long-value'
  };

  const users: UserRepository = {
    findById: async (userId) => usersMap.get(userId) ?? null,
    findByEmail: async (email) => {
      for (const user of usersMap.values()) {
        if (user.email.toLowerCase() === email.toLowerCase()) {
          return user;
        }
      }
      return null;
    },
    upsertByEmail: async (params: UpsertUserParams) => {
      const existing = await users.findByEmail(params.email);
      const user: User = existing
        ? {
            ...existing,
            fullName: params.fullName ?? existing.fullName,
            avatarUrl: params.avatarUrl ?? existing.avatarUrl,
            updatedAt: new Date()
          }
        : {
            id: '11111111-1111-4111-8111-111111111111',
            email: params.email,
            fullName: params.fullName,
            avatarUrl: params.avatarUrl,
            driveFolderId: null,
            createdAt: new Date(),
            updatedAt: new Date()
          };
      usersMap.set(user.id, user);
      return user;
    },
    updateDriveFolderId: async (userId, driveFolderId) => {
      const user = usersMap.get(userId);
      if (user) {
        usersMap.set(userId, { ...user, driveFolderId });
      }
    }
  };

  const authSessions: AuthSessionRepository = {
    create: async (params: CreateAuthSessionParams) => {
      const session: AuthSession = {
        id: '22222222-2222-4222-8222-222222222222',
        userId: params.userId,
        encryptedAccessToken: params.encryptedAccessToken,
        encryptedRefreshToken: params.encryptedRefreshToken,
        accessTokenExpiresAt: params.accessTokenExpiresAt,
        createdAt: new Date(),
        expiresAt: params.expiresAt
      };
      sessionsMap.set(session.id, session);
      return session;
    },
    findActiveById: async (sessionId) => {
      const session = sessionsMap.get(sessionId);
      if (!session || session.expiresAt <= new Date()) {
        return null;
      }
      return session;
    },
    updateAccessToken: async () => {},
    deleteById: async (sessionId) => {
      sessionsMap.delete(sessionId);
    }
  };

  const googleOAuth: GoogleOAuthPort = {
    buildAuthorizationUrl: (state, codeChallenge) => {
      const params = new URLSearchParams({
        client_id: env.googleClientId,
        redirect_uri: env.googleRedirectUri,
        response_type: 'code',
        scope: 'openid email profile https://www.googleapis.com/auth/drive.file',
        state,
        code_challenge: codeChallenge,
        code_challenge_method: 'S256'
      });
      return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
    },
    exchangeCode: async () => ({
      accessToken: 'plain-access-token',
      refreshToken: 'plain-refresh-token',
      expiresInSeconds: 3600
    }),
    refreshAccessToken: async () => ({
      accessToken: 'refreshed-token',
      expiresInSeconds: 3600
    }),
    fetchUserProfile: async () => ({
      email: emailToReturn,
      emailVerified: true,
      name: 'Vyshnav P C',
      picture: 'https://example.com/photo.png'
    })
  };

  const server = createAppServer({
    env,
    pool: null,
    databaseHealth: { checkConnectivity: async () => 'connected' },
    users,
    authSessions,
    googleOAuth
  });

  return { server, env, users, authSessions, sessionsMap };
}

test('HTTP OAuth PKCE flow issues signed HttpOnly cookie, checks /api/auth/me, and logs out', async () => {
  const { server, sessionsMap } = createInMemoryHarness('vyshnavpcnaravoor@gmail.com');
  await new Promise<void>((resolve) => server.listen(0, resolve));

  try {
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const baseUrl = `http://127.0.0.1:${address.port}`;

    const mismatchHostRes = await fetch(`${baseUrl}/api/auth/google`, {
      redirect: 'manual',
      headers: { Referer: 'http://127.0.0.1:5173/login' }
    });
    assert.equal(mismatchHostRes.status, 302);
    assert.equal(
      mismatchHostRes.headers.get('location'),
      'http://localhost:4000/api/auth/google'
    );

    const startRes = await fetch(`${baseUrl}/api/auth/google`, { redirect: 'manual' });
    assert.equal(startRes.status, 302);
    const location = startRes.headers.get('location');
    assert.ok(location);

    const googleAuthUrl = new URL(location);
    const state = googleAuthUrl.searchParams.get('state');
    assert.ok(state);

    const txCookies = startRes.headers.getSetCookie();
    assert.equal(txCookies.length, 1);
    assert.ok(txCookies[0]?.includes('HttpOnly'));
    assert.ok(txCookies[0]?.includes('SameSite=Lax'));
    const txJar = extractCookiePairs(txCookies);
    assert.ok(txJar.jobboard_oauth_tx);

    const callbackRes = await fetch(
      `${baseUrl}/api/auth/google/callback?code=oauth-code-1&state=${encodeURIComponent(state)}`,
      {
        redirect: 'manual',
        headers: {
          Cookie: `jobboard_oauth_tx=${encodeURIComponent(txJar.jobboard_oauth_tx)}`
        }
      }
    );

    assert.equal(callbackRes.status, 302);
    assert.equal(callbackRes.headers.get('location'), 'http://localhost:4000/');

    const sidCookies = callbackRes.headers.getSetCookie();
    const sidJar = extractCookiePairs(sidCookies);
    assert.ok(sidJar.jobboard_sid);
    assert.ok(sidCookies.some((c) => c.startsWith('jobboard_sid=') && c.includes('HttpOnly')));

    const storedSession = sessionsMap.get('22222222-2222-4222-8222-222222222222');
    assert.ok(storedSession);
    assert.notEqual(storedSession.encryptedAccessToken, 'plain-access-token');

    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: `jobboard_sid=${encodeURIComponent(sidJar.jobboard_sid)}` }
    });
    assert.equal(meRes.status, 200);
    const meBody = (await meRes.json()) as {
      authenticated: boolean;
      user: { email: string } | null;
    };
    assert.equal(meBody.authenticated, true);
    assert.equal(meBody.user?.email, 'vyshnavpcnaravoor@gmail.com');

    const tamperedMeRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: `jobboard_sid=${encodeURIComponent(`${sidJar.jobboard_sid}tamper`)}` }
    });
    const tamperedMeBody = (await tamperedMeRes.json()) as { authenticated: boolean };
    assert.equal(tamperedMeBody.authenticated, false);

    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: `jobboard_sid=${encodeURIComponent(sidJar.jobboard_sid)}` }
    });
    assert.equal(logoutRes.status, 200);
    assert.equal(sessionsMap.size, 0);

    const afterLogoutRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: `jobboard_sid=${encodeURIComponent(sidJar.jobboard_sid)}` }
    });
    const afterLogoutBody = (await afterLogoutRes.json()) as { authenticated: boolean };
    assert.equal(afterLogoutBody.authenticated, false);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('HTTP OAuth callback rejects mismatched CSRF state and disallowed email addresses', async () => {
  const { server, sessionsMap } = createInMemoryHarness('stranger@gmail.com');
  await new Promise<void>((resolve) => server.listen(0, resolve));

  try {
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const baseUrl = `http://127.0.0.1:${address.port}`;

    const mismatchHostRes = await fetch(`${baseUrl}/api/auth/google`, {
      redirect: 'manual',
      headers: { Referer: 'http://127.0.0.1:5173/login' }
    });
    assert.equal(mismatchHostRes.status, 302);
    assert.equal(
      mismatchHostRes.headers.get('location'),
      'http://localhost:4000/api/auth/google'
    );

    const startRes = await fetch(`${baseUrl}/api/auth/google`, { redirect: 'manual' });
    const googleAuthUrl = new URL(startRes.headers.get('location') ?? '');
    const state = googleAuthUrl.searchParams.get('state') ?? '';
    const txJar = extractCookiePairs(startRes.headers.getSetCookie());

    const badStateRes = await fetch(
      `${baseUrl}/api/auth/google/callback?code=oauth-code-1&state=wrong-state`,
      {
        redirect: 'manual',
        headers: {
          Cookie: `jobboard_oauth_tx=${encodeURIComponent(txJar.jobboard_oauth_tx ?? '')}`,
          Accept: 'application/json'
        }
      }
    );
    assert.equal(badStateRes.status, 400);

    const deniedJsonRes = await fetch(
      `${baseUrl}/api/auth/google/callback?code=oauth-code-1&state=${encodeURIComponent(state)}`,
      {
        redirect: 'manual',
        headers: {
          Cookie: `jobboard_oauth_tx=${encodeURIComponent(txJar.jobboard_oauth_tx ?? '')}`,
          Accept: 'application/json'
        }
      }
    );
    assert.equal(deniedJsonRes.status, 403);
    assert.equal(sessionsMap.size, 0);

    const startRes2 = await fetch(`${baseUrl}/api/auth/google`, { redirect: 'manual' });
    const googleAuthUrl2 = new URL(startRes2.headers.get('location') ?? '');
    const state2 = googleAuthUrl2.searchParams.get('state') ?? '';
    const txJar2 = extractCookiePairs(startRes2.headers.getSetCookie());

    const deniedHtmlRes = await fetch(
      `${baseUrl}/api/auth/google/callback?code=oauth-code-1&state=${encodeURIComponent(state2)}`,
      {
        redirect: 'manual',
        headers: {
          Cookie: `jobboard_oauth_tx=${encodeURIComponent(txJar2.jobboard_oauth_tx ?? '')}`,
          Accept: 'text/html'
        }
      }
    );
    assert.equal(deniedHtmlRes.status, 302);
    assert.equal(
      deniedHtmlRes.headers.get('location'),
      'http://localhost:4000/login?error=unauthorized_email'
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('requireAuth middleware rejects unauthenticated requests with 401 and attaches auth context', async () => {
  const { users, authSessions, env } = createInMemoryHarness('vyshnavpcnaravoor@gmail.com');
  const user = await users.upsertByEmail({
    email: 'vyshnavpcnaravoor@gmail.com',
    fullName: 'Vyshnav P C',
    avatarUrl: null
  });
  const session = await authSessions.create({
    userId: user.id,
    encryptedAccessToken: 'enc-token',
    encryptedRefreshToken: null,
    accessTokenExpiresAt: new Date(Date.now() + 60_000),
    expiresAt: new Date(Date.now() + 3600_000)
  });

  const cookieSigner = new CookieSigner(env.sessionSecret);
  const validateSession = new ValidateSessionUseCase(
    authSessions,
    users,
    env.allowedGoogleEmail
  );
  const requireAuth = createRequireAuth(validateSession, cookieSigner);

  const router = new HttpRouter();
  router.register(
    'GET',
    '/api/protected',
    requireAuth(async (ctx) => {
      sendJson(ctx.res, 200, { auth: ctx.auth });
    })
  );

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const ctx: HttpContext = { req, res, url, params: {}, auth: null };
    const handled = await router.dispatch(ctx);
    if (!handled) {
      sendJson(res, 404, { error: 'Not found' });
    }
  });

  await new Promise<void>((resolve) => server.listen(0, resolve));
  try {
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const baseUrl = `http://127.0.0.1:${address.port}`;

    const unauthRes = await fetch(`${baseUrl}/api/protected`);
    assert.equal(unauthRes.status, 401);

    const signedSid = cookieSigner.sign(session.id);
    const authedRes = await fetch(`${baseUrl}/api/protected`, {
      headers: { Cookie: `jobboard_sid=${encodeURIComponent(signedSid)}` }
    });
    assert.equal(authedRes.status, 200);
    const body = (await authedRes.json()) as { auth: { userId: string; email: string } };
    assert.equal(body.auth.userId, user.id);
    assert.equal(body.auth.email, 'vyshnavpcnaravoor@gmail.com');

    const bearerAuthedRes = await fetch(`${baseUrl}/api/protected`, {
      headers: { Authorization: `Bearer ${signedSid}` }
    });
    assert.equal(bearerAuthedRes.status, 200);

    const invalidBearerWithValidCookieRes = await fetch(`${baseUrl}/api/protected`, {
      headers: {
        Authorization: 'Bearer invalid.token',
        Cookie: `jobboard_sid=${encodeURIComponent(signedSid)}`
      }
    });
    assert.equal(invalidBearerWithValidCookieRes.status, 401);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Android OAuth PKCE handoff exchanges single-use code for Bearer token and revokes on logout', async () => {
  const { server, sessionsMap } = createInMemoryHarness('vyshnavpcnaravoor@gmail.com');
  await new Promise<void>((resolve) => server.listen(0, resolve));

  try {
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const baseUrl = `http://127.0.0.1:${address.port}`;

    const badParamsRes = await fetch(
      `${baseUrl}/api/auth/google?platform=android&app_state=short&app_challenge=bad`,
      { redirect: 'manual' }
    );
    assert.equal(badParamsRes.status, 400);

    const appState = randomBytes(24).toString('base64url');
    const appVerifier = randomBytes(32).toString('base64url');
    const appChallenge = createHash('sha256').update(appVerifier).digest('base64url');

    const startRes = await fetch(
      `${baseUrl}/api/auth/google?platform=android&app_state=${encodeURIComponent(appState)}&app_challenge=${encodeURIComponent(appChallenge)}`,
      { redirect: 'manual' }
    );
    assert.equal(startRes.status, 302);
    const googleAuthUrl = new URL(startRes.headers.get('location') ?? '');
    const serverState = googleAuthUrl.searchParams.get('state') ?? '';
    const txJar = extractCookiePairs(startRes.headers.getSetCookie());
    assert.ok(txJar.jobboard_oauth_tx);

    const callbackRes = await fetch(
      `${baseUrl}/api/auth/google/callback?code=oauth-code-1&state=${encodeURIComponent(serverState)}`,
      {
        redirect: 'manual',
        headers: {
          Cookie: `jobboard_oauth_tx=${encodeURIComponent(txJar.jobboard_oauth_tx)}`
        }
      }
    );
    assert.equal(callbackRes.status, 302);
    const appRedirectRaw = callbackRes.headers.get('location') ?? '';
    assert.ok(appRedirectRaw.startsWith('com.vyshnavpc.jobboard://oauth/callback?'));
    const sidCookies = callbackRes.headers.getSetCookie();
    assert.ok(!sidCookies.some((c) => c.startsWith('jobboard_sid=') && !c.includes('Max-Age=0')));

    const appRedirectUrl = new URL(appRedirectRaw);
    assert.equal(appRedirectUrl.searchParams.get('state'), appState);
    const handoffCode = appRedirectUrl.searchParams.get('code') ?? '';
    assert.ok(handoffCode.length >= 32);

    const wrongVerifierRes = await fetch(`${baseUrl}/api/auth/mobile/exchange`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: handoffCode,
        codeVerifier: randomBytes(32).toString('base64url')
      })
    });
    assert.equal(wrongVerifierRes.status, 401);

    const replayAfterFailedAttemptRes = await fetch(`${baseUrl}/api/auth/mobile/exchange`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: handoffCode,
        codeVerifier: appVerifier
      })
    });
    assert.equal(replayAfterFailedAttemptRes.status, 401);

    const startRes2 = await fetch(
      `${baseUrl}/api/auth/google?platform=android&app_state=${encodeURIComponent(appState)}&app_challenge=${encodeURIComponent(appChallenge)}`,
      { redirect: 'manual' }
    );
    const serverState2 = new URL(startRes2.headers.get('location') ?? '').searchParams.get('state') ?? '';
    const txJar2 = extractCookiePairs(startRes2.headers.getSetCookie());
    const callbackRes2 = await fetch(
      `${baseUrl}/api/auth/google/callback?code=oauth-code-2&state=${encodeURIComponent(serverState2)}`,
      {
        redirect: 'manual',
        headers: {
          Cookie: `jobboard_oauth_tx=${encodeURIComponent(txJar2.jobboard_oauth_tx ?? '')}`
        }
      }
    );
    const handoffCode2 = new URL(callbackRes2.headers.get('location') ?? '').searchParams.get('code') ?? '';

    const exchangeRes = await fetch(`${baseUrl}/api/auth/mobile/exchange`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: handoffCode2,
        codeVerifier: appVerifier
      })
    });
    assert.equal(exchangeRes.status, 200);
    assert.equal(exchangeRes.headers.get('cache-control'), 'no-store');
    const exchanged = (await exchangeRes.json()) as {
      token: string;
      user: { email: string };
      expiresAt: string;
    };
    assert.ok(exchanged.token.includes('.'));
    assert.equal(exchanged.user.email, 'vyshnavpcnaravoor@gmail.com');
    assert.ok(Date.parse(exchanged.expiresAt) > Date.now());

    const reuseRes = await fetch(`${baseUrl}/api/auth/mobile/exchange`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: handoffCode2,
        codeVerifier: appVerifier
      })
    });
    assert.equal(reuseRes.status, 401);

    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${exchanged.token}` }
    });
    assert.equal(meRes.status, 200);
    const meBody = (await meRes.json()) as { authenticated: boolean; user: { email: string } };
    assert.equal(meBody.authenticated, true);
    assert.equal(meBody.user.email, 'vyshnavpcnaravoor@gmail.com');

    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${exchanged.token}` }
    });
    assert.equal(logoutRes.status, 200);
    assert.equal(sessionsMap.size, 0);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Android OAuth callback redirects unauthorized email errors back to app scheme', async () => {
  const { server, sessionsMap } = createInMemoryHarness('stranger@gmail.com');
  await new Promise<void>((resolve) => server.listen(0, resolve));

  try {
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const baseUrl = `http://127.0.0.1:${address.port}`;

    const appState = randomBytes(24).toString('base64url');
    const appVerifier = randomBytes(32).toString('base64url');
    const appChallenge = createHash('sha256').update(appVerifier).digest('base64url');

    const startRes = await fetch(
      `${baseUrl}/api/auth/google?platform=android&app_state=${encodeURIComponent(appState)}&app_challenge=${encodeURIComponent(appChallenge)}`,
      { redirect: 'manual' }
    );
    const serverState = new URL(startRes.headers.get('location') ?? '').searchParams.get('state') ?? '';
    const txJar = extractCookiePairs(startRes.headers.getSetCookie());

    const callbackRes = await fetch(
      `${baseUrl}/api/auth/google/callback?code=oauth-code-1&state=${encodeURIComponent(serverState)}`,
      {
        redirect: 'manual',
        headers: {
          Cookie: `jobboard_oauth_tx=${encodeURIComponent(txJar.jobboard_oauth_tx ?? '')}`
        }
      }
    );
    assert.equal(callbackRes.status, 302);
    const redirectUrl = new URL(callbackRes.headers.get('location') ?? '');
    assert.equal(redirectUrl.protocol, 'com.vyshnavpc.jobboard:');
    assert.equal(redirectUrl.searchParams.get('error'), 'unauthorized_email');
    assert.equal(redirectUrl.searchParams.get('state'), appState);
    assert.equal(sessionsMap.size, 0);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
