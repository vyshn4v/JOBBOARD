import { BrandLogoMark } from '../components/common/BrandLogo.js';

interface LoginPageProps {
  authErrorCode: string | null;
}

const ERROR_MESSAGES: Record<string, string> = {
  unauthorized_email:
    '403 Forbidden: This Google account is not permitted via ALLOWED_GOOGLE_EMAIL.',
  oauth_denied: 'Google sign-in was cancelled before authorization completed.',
  oauth_state_invalid: 'OAuth verification session expired or state did not match. Please try again.',
  oauth_failed:
    'Unable to complete Google OAuth sign-in. Verify GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env.'
};

export function LoginPage({ authErrorCode }: LoginPageProps) {
  const errorText = authErrorCode
    ? (ERROR_MESSAGES[authErrorCode] ?? 'Authentication failed. Please try again.')
    : null;

  return (
    <section className="login-shell" aria-labelledby="login-heading">
      <div className="login-card">
        <div className="brand-lockup login-brand">
          <BrandLogoMark size={34} />
          <span className="brand-wordmark">
            <span className="brand-strong">jobboard</span>{' '}
            <span className="brand-light">tracker</span>
          </span>
        </div>

        <h1 id="login-heading">
          Track every application.{' '}
          <span className="headline-muted">Keep companies, HRs, and Drive resumes organized.</span>
        </h1>

        {errorText ? (
          <div className="alert-error" role="alert">
            {errorText}
          </div>
        ) : null}

        <div className="login-actions">
          <a href="/api/auth/google" className="btn btn-stripe btn-block">
            Continue with Google ›
          </a>
        </div>

        <dl className="meta-strip">
          <div>
            <dt>Auth Gate</dt>
            <dd>
              <code>ALLOWED_GOOGLE_EMAIL</code>
            </dd>
          </div>
          <div>
            <dt>Resume Storage</dt>
            <dd>
              Google Drive (<code>JOBBOARD Resumes</code>)
            </dd>
          </div>
          <div>
            <dt>Database</dt>
            <dd>PostgreSQL 19</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
