import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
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
import type { RouteHandler } from '../router.js';

export interface AuthControllerDependencies {
  googleOAuth: GoogleOAuthPort;
  authenticateWithGoogle: AuthenticateWithGoogleUseCase;
  getCurrentUser: GetCurrentUserUseCase;
  logout: LogoutUseCase;
  tokenCipher: TokenCipherPort;
  cookieSigner: CookieSigner;
  appOrigin: string;
  googleRedirectUri?: string | undefined;
}

export interface AuthController {
  startGoogleLogin: RouteHandler;
  handleGoogleCallback: RouteHandler;
  getCurrentUser: RouteHandler;
  logout: RouteHandler;
}

interface OAuthTransactionPayload {
  state: string;
  codeVerifier: string;
  expiresAt: number;
}

function prefersHtmlResponse(acceptHeader: string | undefined): boolean {
  return typeof acceptHeader === 'string' && acceptHeader.toLowerCase().includes('text/html');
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
    return {
      state: parsed.state,
      codeVerifier: parsed.codeVerifier,
      expiresAt: parsed.expiresAt
    };
  } catch {
    return null;
  }
}

export function createAuthController(deps: AuthControllerDependencies): AuthController {
  const isSecureOrigin = deps.appOrigin.startsWith('https://');
  const normalizedOrigin = deps.appOrigin.replace(/\/+$/, '');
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

  function sendAuthFailure(
    ctx: HttpContext,
    statusCode: number,
    code: string,
    message: string,
    redirectErrorCode: string
  ): void {
    ctx.res.setHeader('Cache-Control', 'no-store');
    if (prefersHtmlResponse(ctx.req.headers.accept)) {
      sendRedirect(ctx.res, `${normalizedOrigin}/login?error=${encodeURIComponent(redirectErrorCode)}`);
      return;
    }
    sendJson(ctx.res, statusCode, { error: message, code });
  }

  return {
    async startGoogleLogin(ctx) {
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

      const state = randomBytes(24).toString('base64url');
      const codeVerifier = randomBytes(32).toString('base64url');
      const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
      const forceConsent = ctx.url.searchParams.get('consent') === '1';
      const authorizationUrl = deps.googleOAuth.buildAuthorizationUrl(
        state,
        codeChallenge,
        forceConsent
      );

      const txPayload: OAuthTransactionPayload = {
        state,
        codeVerifier,
        expiresAt: Date.now() + OAUTH_TX_MAX_AGE_SECONDS * 1000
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

      const oauthError = ctx.url.searchParams.get('error');
      if (oauthError) {
        clearSessionCookie(ctx);
        sendAuthFailure(
          ctx,
          403,
          'FORBIDDEN',
          'Google authorization was denied.',
          'oauth_denied'
        );
        return;
      }

      const code = ctx.url.searchParams.get('code');
      const returnedState = ctx.url.searchParams.get('state');
      const cookies = parseCookies(ctx.req.headers.cookie);
      const rawTxCookie = cookies[OAUTH_TX_COOKIE_NAME];

      if (!code || !returnedState || !rawTxCookie) {
        clearSessionCookie(ctx);
        sendAuthFailure(
          ctx,
          400,
          'VALIDATION',
          'Missing OAuth verification parameters.',
          'oauth_state_invalid'
        );
        return;
      }

      const tx = parseOAuthTransaction(rawTxCookie, deps.tokenCipher);
      if (!tx || !safeEqualStrings(tx.state, returnedState)) {
        clearSessionCookie(ctx);
        sendAuthFailure(
          ctx,
          400,
          'VALIDATION',
          'Invalid or expired OAuth state.',
          'oauth_state_invalid'
        );
        return;
      }

      try {
        const result = await deps.authenticateWithGoogle.execute(code, tx.codeVerifier);
        const signedSessionId = deps.cookieSigner.sign(result.sessionId);

        ctx.res.setHeader('Cache-Control', 'no-store');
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
        clearSessionCookie(ctx);
        if (error instanceof DomainError && error.code === 'FORBIDDEN') {
          sendAuthFailure(ctx, 403, error.code, error.message, 'unauthorized_email');
          return;
        }
        const mapped = mapErrorToHttp(error);
        sendAuthFailure(
          ctx,
          mapped.statusCode,
          mapped.body.code,
          mapped.body.error,
          'oauth_failed'
        );
      }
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
