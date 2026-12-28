import type { CautiousApplicationMatchDto } from '../../types/index.js';
import { StatusBadge } from './StatusBadge.js';

interface CautionMatchesBannerProps {
  heading: string;
  description?: string;
  matches: CautiousApplicationMatchDto[];
  openInNewTab?: boolean;
  highlightMatchedHrs?: boolean;
  onNavigate?: (path: string) => void;
}

function formatFlagDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return iso.slice(0, 10);
  }
  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}

export function CautionMatchesBanner({
  heading,
  description,
  matches,
  openInNewTab = false,
  highlightMatchedHrs = true,
  onNavigate
}: CautionMatchesBannerProps) {
  if (matches.length === 0) {
    return null;
  }

  return (
    <div className="caution-banner" role="status" aria-live="polite">
      <div className="caution-banner-head">
        <span className="caution-banner-title">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
          <span>{heading}</span>
        </span>
        {description ? <p className="caution-banner-sub">{description}</p> : null}
      </div>

      <ul className="caution-banner-list">
        {matches.map((match) => {
          const href = `/jobs/${encodeURIComponent(match.id)}`;
          const matchedHrSet = new Set(match.matchedHrIds);
          return (
            <li key={match.id} className="caution-banner-item">
              <div className="caution-banner-item-top">
                <a
                  href={href}
                  className="caution-banner-link"
                  target={openInNewTab ? '_blank' : undefined}
                  rel={openInNewTab ? 'noreferrer' : undefined}
                  onClick={
                    !openInNewTab && onNavigate
                      ? (event) => {
                          event.preventDefault();
                          onNavigate(href);
                        }
                      : undefined
                  }
                >
                  {match.jobTitle} at {match.companyName}
                  {openInNewTab ? ' ↗' : ' ›'}
                </a>
                <StatusBadge status={match.status} />
                {match.archivedAt ? (
                  <span className="stripe-tag">Archived</span>
                ) : null}
              </div>

              <div className="caution-banner-meta">
                Applied {match.appliedAt} • Flagged {formatFlagDate(match.cautionedAt)}
                {match.hrContacts.length > 0 ? (
                  <>
                    {' '}
                    • HR:{' '}
                    {match.hrContacts
                      .map((hr) =>
                        highlightMatchedHrs && matchedHrSet.has(hr.id)
                          ? `${hr.fullName} (selected)`
                          : hr.fullName
                      )
                      .join(', ')}
                  </>
                ) : null}
              </div>

              <p className="caution-reason-text">
                {match.cautionReason ?? 'No reason recorded.'}
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
