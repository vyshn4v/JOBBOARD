import test from 'node:test';
import assert from 'node:assert/strict';
import { AuthenticateWithGoogleUseCase } from '../src/application/useCases/auth/AuthenticateWithGoogleUseCase.js';
import { GetCurrentUserUseCase } from '../src/application/useCases/auth/GetCurrentUserUseCase.js';
import { LogoutUseCase } from '../src/application/useCases/auth/LogoutUseCase.js';
import { ValidateSessionUseCase } from '../src/application/useCases/auth/ValidateSessionUseCase.js';
import type { AuthSession } from '../src/domain/entities/AuthSession.js';
import type { User } from '../src/domain/entities/User.js';
import { DomainError } from '../src/domain/errors/DomainError.js';
import type {
  AuthSessionRepository,
  CreateAuthSessionParams
} from '../src/domain/repositories/AuthSessionRepository.js';
import type { UpsertUserParams, UserRepository } from '../src/domain/repositories/UserRepository.js';
import type { GoogleOAuthPort, GoogleUserProfile } from '../src/domain/services/GoogleOAuthPort.js';
import { AesGcmCipher } from '../src/infrastructure/security/AesGcmCipher.js';

function createMocks(profile: GoogleUserProfile) {
  let storedUser: User | null = null;
  let storedSession: AuthSession | null = null;
  let deleteCalledWith: string | null = null;

  const googleOAuth: GoogleOAuthPort = {
    buildAuthorizationUrl: () => 'https://accounts.google.com/o/oauth2/v2/auth',
    exchangeCode: async () => ({
      accessToken: 'raw-access-token',
      refreshToken: 'raw-refresh-token',
      expiresInSeconds: 3600
    }),
    refreshAccessToken: async () => ({
      accessToken: 'refreshed-access-token',
      expiresInSeconds: 3600
    }),
    fetchUserProfile: async () => profile
  };

  const users: UserRepository = {
    findById: async (userId) => (storedUser && storedUser.id === userId ? storedUser : null),
    findByEmail: async (email) =>
      storedUser && storedUser.email.toLowerCase() === email.toLowerCase() ? storedUser : null,
    upsertByEmail: async (params: UpsertUserParams) => {
      storedUser = {
        id: '11111111-1111-4111-8111-111111111111',
        email: params.email,
        fullName: params.fullName,
        avatarUrl: params.avatarUrl,
        driveFolderId: null,
        createdAt: new Date(),
        updatedAt: new Date()
      };
      return storedUser;
    },
    updateDriveFolderId: async () => {}
  };

  const authSessions: AuthSessionRepository = {
    create: async (params: CreateAuthSessionParams) => {
      storedSession = {
        id: '22222222-2222-4222-8222-222222222222',
        userId: params.userId,
        encryptedAccessToken: params.encryptedAccessToken,
        encryptedRefreshToken: params.encryptedRefreshToken,
        accessTokenExpiresAt: params.accessTokenExpiresAt,
        createdAt: new Date(),
        expiresAt: params.expiresAt
      };
      return storedSession;
    },
    findActiveById: async (sessionId) =>
      storedSession && storedSession.id === sessionId && storedSession.expiresAt > new Date()
        ? storedSession
        : null,
    updateAccessToken: async () => {},
    deleteById: async (sessionId) => {
      deleteCalledWith = sessionId;
      if (storedSession && storedSession.id === sessionId) {
        storedSession = null;
      }
    }
  };

  const cipher = new AesGcmCipher('unit-test-secret-key');

  return {
    googleOAuth,
    users,
    authSessions,
    cipher,
    getStoredUser: () => storedUser,
    getStoredSession: () => storedSession,
    getDeleteCalledWith: () => deleteCalledWith
  };
}

test('AuthenticateWithGoogleUseCase permits configured email and encrypts OAuth tokens', async () => {
  const mocks = createMocks({
    email: 'VyshnavPCNaravoor@gmail.com ',
    emailVerified: true,
    name: 'Vyshnav P C',
    picture: 'https://example.com/avatar.png'
  });

  const useCase = new AuthenticateWithGoogleUseCase(
    mocks.googleOAuth,
    mocks.users,
    mocks.authSessions,
    mocks.cipher,
    'vyshnavpcnaravoor@gmail.com'
  );

  const result = await useCase.execute('auth-code', 'pkce-verifier');

  assert.equal(result.email, 'vyshnavpcnaravoor@gmail.com');
  assert.equal(result.sessionId, '22222222-2222-4222-8222-222222222222');

  const savedSession = mocks.getStoredSession();
  assert.ok(savedSession);
  assert.notEqual(savedSession.encryptedAccessToken, 'raw-access-token');
  assert.notEqual(savedSession.encryptedRefreshToken, 'raw-refresh-token');
  assert.equal(mocks.cipher.decrypt(savedSession.encryptedAccessToken), 'raw-access-token');
  assert.equal(
    mocks.cipher.decrypt(savedSession.encryptedRefreshToken ?? ''),
    'raw-refresh-token'
  );
});

test('AuthenticateWithGoogleUseCase rejects unauthorized emails with FORBIDDEN', async () => {
  const mocks = createMocks({
    email: 'unauthorized@gmail.com',
    emailVerified: true,
    name: 'Other Person',
    picture: null
  });

  const useCase = new AuthenticateWithGoogleUseCase(
    mocks.googleOAuth,
    mocks.users,
    mocks.authSessions,
    mocks.cipher,
    'vyshnavpcnaravoor@gmail.com'
  );

  await assert.rejects(
    () => useCase.execute('auth-code', 'pkce-verifier'),
    (error) => error instanceof DomainError && error.code === 'FORBIDDEN'
  );

  assert.equal(mocks.getStoredUser(), null);
  assert.equal(mocks.getStoredSession(), null);
});

test('AuthenticateWithGoogleUseCase rejects unverified email accounts', async () => {
  const mocks = createMocks({
    email: 'vyshnavpcnaravoor@gmail.com',
    emailVerified: false,
    name: 'Vyshnav P C',
    picture: null
  });

  const useCase = new AuthenticateWithGoogleUseCase(
    mocks.googleOAuth,
    mocks.users,
    mocks.authSessions,
    mocks.cipher,
    'vyshnavpcnaravoor@gmail.com'
  );

  await assert.rejects(
    () => useCase.execute('auth-code', 'pkce-verifier'),
    (error) => error instanceof DomainError && error.code === 'FORBIDDEN'
  );
});

test('ValidateSessionUseCase, GetCurrentUserUseCase, and LogoutUseCase manage session lifecycle', async () => {
  const mocks = createMocks({
    email: 'vyshnavpcnaravoor@gmail.com',
    emailVerified: true,
    name: 'Vyshnav P C',
    picture: null
  });

  const authUseCase = new AuthenticateWithGoogleUseCase(
    mocks.googleOAuth,
    mocks.users,
    mocks.authSessions,
    mocks.cipher,
    'vyshnavpcnaravoor@gmail.com'
  );
  const created = await authUseCase.execute('code', 'verifier');

  const validateSession = new ValidateSessionUseCase(
    mocks.authSessions,
    mocks.users,
    'vyshnavpcnaravoor@gmail.com'
  );
  const getCurrentUser = new GetCurrentUserUseCase(validateSession);
  const logout = new LogoutUseCase(mocks.authSessions);

  const anonymousState = await getCurrentUser.execute(null);
  assert.deepEqual(anonymousState, { authenticated: false, user: null });

  const authedState = await getCurrentUser.execute(created.sessionId);
  assert.equal(authedState.authenticated, true);
  assert.equal(authedState.user?.email, 'vyshnavpcnaravoor@gmail.com');

  await logout.execute(created.sessionId);
  assert.equal(mocks.getDeleteCalledWith(), created.sessionId);

  const afterLogoutState = await getCurrentUser.execute(created.sessionId);
  assert.deepEqual(afterLogoutState, { authenticated: false, user: null });
});
