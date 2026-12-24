import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { MobileAuthExchangeInput, MobileAuthExchangeResultDto } from '@jobboard/shared';
import type { AuthenticateWithGoogleUseCase } from '../../../application/useCases/auth/AuthenticateWithGoogleUseCase.js';
import type { GetCurrentUserUseCase } from '../../../application/useCases/auth/GetCurrentUserUseCase.js';
import type { LogoutUseCase } from '../../../application/useCases/auth/LogoutUseCase.js';
import { DomainError } from '../../../domain/errors/DomainError.js';
import type { GoogleOAuthPort } from '../../../domain/services/GoogleOAuthPort.js';
import type { TokenCipherPort } from '../../../domain/services/TokenCipherPort.js';
import type { CookieSigner } from '../../../infrastructure/security/CookieSigner.js';
import { sendJson, sendRedirect, type HttpContext } from '../context.js';
import {
  OAUTH_TX_COOKIE_NAME,
  OAUTH_TX_MAX_AGE_SECONDS,
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  appendSetCookie,
  extractVerifiedSessionId,
  parseCookies,
  serializeCookie
} from '../cookies.js';
import { mapErrorToHttp } from '../errorMapper.js';
import { MobileAuthHandoffStore } from '../mobileAuthHandoff.js';
import { readJsonBody } from '../requestBody.js';
import type { RouteHandler } from '../router.js';

export const ANDROID_OAUTH_REDIRECT_URI = 'com.vyshnavpc.jobboard://oauth/callback';
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;

export interface AuthControllerDependencies {
  googleOAuth: GoogleOAuthPort;
  authenticateWithGoogle: AuthenticateWithGoogleUseCase;
  getCurrentUser: GetCurrentUserUseCase;
  logout: LogoutUseCase;
  tokenCipher: TokenCipherPort;
  cookieSigner: CookieSigner;
  appOrigin: string;
  googleRedirectUri?: string | undefined;
  mobileAuthHandoff?: MobileAuthHandoffStore | undefined;
}

export interface AuthController {
  startGoogleLogin: RouteHandler;
  handleGoogleCallback: RouteHandler;
  exchangeMobileCode: RouteHandler;
  getCurrentUser: RouteHandler;
  logout: RouteHandler;
}

interface OAuthTransactionPayload {
  state: string;
  codeVerifier: string;
  expiresAt: number;
  platform?: 'web' | 'android' | undefined;
  appState?: string | undefined;
  appChallenge?: string | undefined;
}

function prefersHtmlResponse(acceptHeader: string | undefined): boolean {
  return typeof acceptHeader === 'string' && acceptHeader.toLowerCase().includes('text/html');
}

function isValidBase64UrlToken(value: string | null, minLength: number, maxLength: number): value is string {
  return (
    typeof value === 'string' &&
    value.length >= minLength &&
    value.length <= maxLength &&
    BASE64URL_PATTERN.test(value)
  );
}

function safeEqualStrings(left: string, right: string): boolean {
  const leftBuf = Buffer.from(left, 'utf8');
  const rightBuf = Buffer.from(right, 'utf8');
  if (leftBuf.length !== rightBuf.length) {
    return false;
  }
  return timingSafeEqual(leftBuf, rightBuf);
}

function parseOAuthTransaction(rawEncrypted: string, tokenCipher: TokenCipherPort): OAuthTransactionPayload | null {
  try {
    const decrypted = tokenCipher.decrypt(rawEncrypted);
    const parsed = JSON.parse(decrypted) as Partial<OAuthTransactionPayload>;
    if (
      typeof parsed.state !== 'string' ||
      parsed.state.length === 0 ||
      typeof parsed.codeVerifier !== 'string' ||
      parsed.codeVerifier.length === 0 ||
      typeof parsed.expiresAt !== 'number' ||
      parsed.expiresAt < Date.now()
    ) {
      return null;
    }
    if (parsed.platform === 'android') {
      if (
        !isValidBase64UrlToken(parsed.appState ?? null, 22, 128) ||
        !isValidBase64UrlToken(parsed.appChallenge ?? null, 43, 128)
      ) {
        return null;
      }
      return {
        state: parsed.state,
        codeVerifier: parsed.codeVerifier,
        expiresAt: parsed.expiresAt,
        platform: 'android',
        appState: parsed.appState,
        appChallenge: parsed.appChallenge
      };
    }
    return {
      state: parsed.state,
      codeVerifier: parsed.codeVerifier,
      expiresAt: parsed.expiresAt,
      platform: 'web'
    };
  } catch {
    return null;
  }
}

export function createAuthController(deps: AuthControllerDependencies): AuthController {
  const isSecureOrigin = deps.appOrigin.startsWith('https://');
  const normalizedOrigin = deps.appOrigin.replace(/\/+$/, '');
  const mobileHandoff = deps.mobileAuthHandoff ?? new MobileAuthHandoffStore();
  const redirectUrl = (() => {
    try {
      return deps.googleRedirectUri ? new URL(deps.googleRedirectUri) : null;
    } catch {
      return null;
    }
  })();

  function clearOAuthTxCookie(ctx: HttpContext): void {
    appendSetCookie(
      ctx.res,
      serializeCookie(OAUTH_TX_COOKIE_NAME, '', {
        path: '/',
        httpOnly: true,
        sameSite: 'Lax',
        secure: isSecureOrigin,
        maxAgeSeconds: 0
      })
    );
  }

  function clearSessionCookie(ctx: HttpContext): void {
    appendSetCookie(
      ctx.res,
      serializeCookie(SESSION_COOKIE_NAME, '', {
        path: '/',
        httpOnly: true,
        sameSite: 'Lax',
        secure: isSecureOrigin,
        maxAgeSeconds: 0
      })
    );
  }

  function buildAndroidRedirect(params: Record<string, string>): string {
    const query = new URLSearchParams(params);
    return `${ANDROID_OAUTH_REDIRECT_URI}?${query.toString()}`;
  }

  function sendAuthFailure(
    ctx: HttpContext,
    statusCode: number,
    code: string,
    message: string,
    redirectErrorCode: string,
    androidAppState?: string
  ): void {
    ctx.res.setHeader('Cache-Control', 'no-store');
    if (androidAppState) {
      sendRedirect(
        ctx.res,
        buildAndroidRedirect({
          error: redirectErrorCode,
          state: androidAppState
        })
      );
      return;
    }
    if (prefersHtmlResponse(ctx.req.headers.accept)) {
      sendRedirect(ctx.res, `${normalizedOrigin}/login?error=${encodeURIComponent(redirectErrorCode)}`);
      return;
    }
    sendJson(ctx.res, statusCode, { error: message, code });
  }

  return {
    async startGoogleLogin(ctx) {
      const isAndroid = ctx.url.searchParams.get('platform') === 'android';
      let appState: string | undefined;
      let appChallenge: string | undefined;

      if (isAndroid) {
        const rawAppState = ctx.url.searchParams.get('app_state');
        const rawAppChallenge = ctx.url.searchParams.get('app_challenge');
        if (!isValidBase64UrlToken(rawAppState, 22, 128)) {
          throw new DomainError('VALIDATION', 'Invalid mobile OAuth state parameter.');
        }
        if (!isValidBase64UrlToken(rawAppChallenge, 43, 128)) {
          throw new DomainError('VALIDATION', 'Invalid mobile OAuth PKCE challenge.');
        }
        appState = rawAppState;
        appChallenge = rawAppChallenge;
      } else {
        const refererHeader = ctx.req.headers.referer;
        if (redirectUrl && typeof refererHeader === 'string' && refererHeader.length > 0) {
          try {
            const refererUrl = new URL(refererHeader);
            if (refererUrl.hostname !== redirectUrl.hostname) {
              sendRedirect(ctx.res, `${redirectUrl.origin}/api/auth/google`);
              return;
            }
          } catch {
            
          }
        }
      }

      const state = randomBytes(24).toString('base64url');
      const codeVerifier = randomBytes(32).toString('base64url');
      const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
      const forceConsent = ctx.url.searchParams.get('consent') === '1';
      const authorizationUrl = deps.googleOAuth.buildAuthorizationUrl(
        state,
        codeChallenge,
        forceConsent
      );

      const txPayload: OAuthTransactionPayload = isAndroid
        ? {
            state,
            codeVerifier,
            expiresAt: Date.now() + OAUTH_TX_MAX_AGE_SECONDS * 1000,
            platform: 'android',
            appState,
            appChallenge
          }
        : {
            state,
            codeVerifier,
            expiresAt: Date.now() + OAUTH_TX_MAX_AGE_SECONDS * 1000,
            platform: 'web'
          };
      const encryptedTx = deps.tokenCipher.encrypt(JSON.stringify(txPayload));

      ctx.res.setHeader('Cache-Control', 'no-store');
      appendSetCookie(
        ctx.res,
        serializeCookie(OAUTH_TX_COOKIE_NAME, encryptedTx, {
          path: '/',
          httpOnly: true,
          sameSite: 'Lax',
          secure: isSecureOrigin,
          maxAgeSeconds: OAUTH_TX_MAX_AGE_SECONDS
        })
      );
      sendRedirect(ctx.res, authorizationUrl);
    },

    async handleGoogleCallback(ctx) {
      clearOAuthTxCookie(ctx);

      const cookies = parseCookies(ctx.req.headers.cookie);
      const rawTxCookie = cookies[OAUTH_TX_COOKIE_NAME];
      const tx = rawTxCookie ? parseOAuthTransaction(rawTxCookie, deps.tokenCipher) : null;
      const androidAppState = tx?.platform === 'android' ? tx.appState : undefined;

      const oauthError = ctx.url.searchParams.get('error');
      if (oauthError) {
        if (!androidAppState) {
          clearSessionCookie(ctx);
        }
        sendAuthFailure(
          ctx,
          403,
          'FORBIDDEN',
          'Google authorization was denied.',
          'oauth_denied',
          androidAppState
        );
        return;
      }

      const code = ctx.url.searchParams.get('code');
      const returnedState = ctx.url.searchParams.get('state');

      if (!code || !returnedState || !tx) {
        clearSessionCookie(ctx);
        sendAuthFailure(
          ctx,
          400,
          'VALIDATION',
          'Missing OAuth verification parameters.',
          'oauth_state_invalid',
          androidAppState
        );
        return;
      }

      if (!safeEqualStrings(tx.state, returnedState)) {
        if (!androidAppState) {
          clearSessionCookie(ctx);
        }
        sendAuthFailure(
          ctx,
          400,
          'VALIDATION',
          'Invalid or expired OAuth state.',
          'oauth_state_invalid',
          androidAppState
        );
        return;
      }

      try {
        const result = await deps.authenticateWithGoogle.execute(code, tx.codeVerifier);
        const signedSessionId = deps.cookieSigner.sign(result.sessionId);

        ctx.res.setHeader('Cache-Control', 'no-store');
        if (tx.platform === 'android' && tx.appState && tx.appChallenge) {
          const sessionExpiresAt = new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000);
          const handoffCode = mobileHandoff.issue(
            result.sessionId,
            signedSessionId,
            tx.appChallenge,
            sessionExpiresAt
          );
          sendRedirect(
            ctx.res,
            buildAndroidRedirect({
              code: handoffCode,
              state: tx.appState
            })
          );
          return;
        }

        appendSetCookie(
          ctx.res,
          serializeCookie(SESSION_COOKIE_NAME, signedSessionId, {
            path: '/',
            httpOnly: true,
            sameSite: 'Lax',
            secure: isSecureOrigin,
            maxAgeSeconds: SESSION_MAX_AGE_SECONDS
          })
        );
        sendRedirect(ctx.res, `${normalizedOrigin}/`);
      } catch (error) {
        if (!androidAppState) {
          clearSessionCookie(ctx);
        }
        if (error instanceof DomainError && error.code === 'FORBIDDEN') {
          sendAuthFailure(
            ctx,
            403,
            error.code,
            error.message,
            'unauthorized_email',
            androidAppState
          );
          return;
        }
        const mapped = mapErrorToHttp(error);
        sendAuthFailure(
          ctx,
          mapped.statusCode,
          mapped.body.code,
          mapped.body.error,
          'oauth_failed',
          androidAppState
        );
      }
    },

    async exchangeMobileCode(ctx) {
      ctx.res.setHeader('Cache-Control', 'no-store');
      const body = await readJsonBody<MobileAuthExchangeInput>(ctx.req);
      if (
        !isValidBase64UrlToken(body.code ?? null, 32, 128) ||
        !isValidBase64UrlToken(body.codeVerifier ?? null, 43, 128)
      ) {
        throw new DomainError('VALIDATION', 'Invalid mobile authentication exchange payload.');
      }

      const handoff = mobileHandoff.consume(body.code, body.codeVerifier);
      if (!handoff) {
        throw new DomainError('UNAUTHORIZED', 'Authorization code is invalid or expired.');
      }

      const sessionState = await deps.getCurrentUser.execute(handoff.sessionId);
      if (!sessionState.authenticated || !sessionState.user) {
        throw new DomainError('UNAUTHORIZED', 'Session is no longer valid.');
      }

      const payload: MobileAuthExchangeResultDto = {
        token: handoff.signedSessionId,
        user: sessionState.user,
        expiresAt: handoff.sessionExpiresAt.toISOString()
      };
      sendJson(ctx.res, 200, payload);
    },

    async getCurrentUser(ctx) {
      ctx.res.setHeader('Cache-Control', 'no-store');
      const sessionId = extractVerifiedSessionId(ctx.req, deps.cookieSigner);
      const sessionState = await deps.getCurrentUser.execute(sessionId);
      sendJson(ctx.res, 200, sessionState);
    },

    async logout(ctx) {
      ctx.res.setHeader('Cache-Control', 'no-store');
      const sessionId = extractVerifiedSessionId(ctx.req, deps.cookieSigner);
      await deps.logout.execute(sessionId);
      clearSessionCookie(ctx);
      sendJson(ctx.res, 200, { ok: true });
    }
  };
}
