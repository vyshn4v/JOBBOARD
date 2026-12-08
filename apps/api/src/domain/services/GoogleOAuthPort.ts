export interface GoogleOAuthTokens {
  accessToken: string;
  refreshToken: string | null;
  expiresInSeconds: number;
}

export interface GoogleUserProfile {
  email: string;
  emailVerified: boolean;
  name: string | null;
  picture: string | null;
}

export interface GoogleOAuthPort {
  buildAuthorizationUrl(state: string, codeChallenge: string, forceConsent?: boolean): string;
  exchangeCode(code: string, codeVerifier: string): Promise<GoogleOAuthTokens>;
  refreshAccessToken(refreshToken: string): Promise<{ accessToken: string; expiresInSeconds: number }>;
  fetchUserProfile(accessToken: string): Promise<GoogleUserProfile>;
}
