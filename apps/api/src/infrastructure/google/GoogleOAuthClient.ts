import { DomainError } from '../../domain/errors/DomainError.js';
import type {
  GoogleOAuthPort,
  GoogleOAuthTokens,
  GoogleUserProfile
} from '../../domain/services/GoogleOAuthPort.js';

const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_ENDPOINT = 'https://openidconnect.googleapis.com/v1/userinfo';
const BASE_IDENTITY_SCOPES = 'openid email profile';
const DEFAULT_DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';

export interface GoogleOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  driveScope?: string | undefined;
}

interface TokenEndpointPayload {
  access_token?: unknown;
  refresh_token?: unknown;
  expires_in?: unknown;
  error?: unknown;
  error_description?: unknown;
}

interface UserInfoPayload {
  email?: unknown;
  email_verified?: unknown;
  name?: unknown;
  picture?: unknown;
  error?: unknown;
  error_description?: unknown;
}

export class GoogleOAuthClient implements GoogleOAuthPort {
  constructor(
    private readonly config: GoogleOAuthConfig,
    private readonly fetchFn: typeof fetch = globalThis.fetch
  ) {}

  private requireCredentials(): GoogleOAuthConfig {
    if (
      this.config.clientId.trim().length === 0 ||
      this.config.clientSecret.trim().length === 0 ||
      this.config.redirectUri.trim().length === 0
    ) {
      throw new DomainError('EXTERNAL_SERVICE', 'Google OAuth credentials are not configured.');
    }
    return this.config;
  }

  buildAuthorizationUrl(state: string, codeChallenge: string, forceConsent = false): string {
    const config = this.requireCredentials();
    const driveScope = config.driveScope?.trim() || DEFAULT_DRIVE_SCOPE;
    const params = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: config.redirectUri,
      response_type: 'code',
      scope: `${BASE_IDENTITY_SCOPES} ${driveScope}`,
      access_type: 'offline',
      include_granted_scopes: 'true',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256'
    });
    if (forceConsent) {
      params.set('prompt', 'consent');
    }
    return `${GOOGLE_AUTH_ENDPOINT}?${params.toString()}`;
  }

  async exchangeCode(code: string, codeVerifier: string): Promise<GoogleOAuthTokens> {
    const config = this.requireCredentials();
    const body = new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
      code_verifier: codeVerifier,
      grant_type: 'authorization_code'
    });

    const response = await this.fetchFn(GOOGLE_TOKEN_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body
    });

    const payload = (await response.json().catch(() => null)) as TokenEndpointPayload | null;
    if (!response.ok || !payload || typeof payload.access_token !== 'string' || payload.access_token.length === 0) {
      const detail =
        payload && typeof payload.error_description === 'string'
          ? payload.error_description
          : 'Failed to exchange authorization code with Google.';
      throw new DomainError('EXTERNAL_SERVICE', detail);
    }

    const expiresInSeconds =
      typeof payload.expires_in === 'number' && Number.isFinite(payload.expires_in) && payload.expires_in > 0
        ? payload.expires_in
        : 3600;

    return {
      accessToken: payload.access_token,
      refreshToken: typeof payload.refresh_token === 'string' && payload.refresh_token.length > 0 ? payload.refresh_token : null,
      expiresInSeconds
    };
  }

  async refreshAccessToken(
    refreshToken: string
  ): Promise<{ accessToken: string; expiresInSeconds: number }> {
    const config = this.requireCredentials();
    const body = new URLSearchParams({
      refresh_token: refreshToken,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      grant_type: 'refresh_token'
    });

    const response = await this.fetchFn(GOOGLE_TOKEN_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body
    });

    const payload = (await response.json().catch(() => null)) as TokenEndpointPayload | null;
    if (!response.ok || !payload || typeof payload.access_token !== 'string' || payload.access_token.length === 0) {
      throw new DomainError('UNAUTHORIZED', 'Google OAuth session expired. Please sign in again.');
    }

    const expiresInSeconds =
      typeof payload.expires_in === 'number' && Number.isFinite(payload.expires_in) && payload.expires_in > 0
        ? payload.expires_in
        : 3600;

    return {
      accessToken: payload.access_token,
      expiresInSeconds
    };
  }

  async fetchUserProfile(accessToken: string): Promise<GoogleUserProfile> {
    const response = await this.fetchFn(GOOGLE_USERINFO_ENDPOINT, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    });

    const payload = (await response.json().catch(() => null)) as UserInfoPayload | null;
    if (!response.ok || !payload || typeof payload.email !== 'string' || payload.email.length === 0) {
      throw new DomainError('EXTERNAL_SERVICE', 'Unable to verify Google account profile.');
    }

    return {
      email: payload.email,
      emailVerified: payload.email_verified === true,
      name: typeof payload.name === 'string' ? payload.name : null,
      picture: typeof payload.picture === 'string' ? payload.picture : null
    };
  }
}
