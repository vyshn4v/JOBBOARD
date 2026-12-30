import { useId } from 'react';
import type { AppRoute } from '../../types/index.js';

const BRAND_GLYPH_PATH =
  'M19.5,21 H22.5 V17.3 C22.5,14.65 24.65,12.5 27.3,12.5 H36.7 C39.35,12.5 41.5,14.65 41.5,17.3 V21 H44.5 A7.5,7.5 0 0 1 52,28.5 V44 A7.5,7.5 0 0 1 44.5,51.5 H19.5 A7.5,7.5 0 0 1 12,44 V28.5 A7.5,7.5 0 0 1 19.5,21 Z M27.2,21 H36.8 V17.9 C36.8,17.4 36.4,17 35.9,17 H28.1 C27.6,17 27.2,17.4 27.2,17.9 Z M20.46,37.44 L28.9,45.88 L43.54,31.24 A2.6,2.6 0 0 0 39.86,27.56 L28.9,38.52 L24.14,33.76 A2.6,2.6 0 0 0 20.46,37.44 Z';

interface BrandLogoMarkProps {
  size?: number;
  className?: string;
}

export function BrandLogoMark({ size = 26, className }: BrandLogoMarkProps) {
  const uid = useId().replaceAll(':', '');
  const gradId = `jb-bg-${uid}`;
  const clipId = `jb-clip-${uid}`;

  return (
    <svg
      className={className ? `brand-logo-mark ${className}` : 'brand-logo-mark'}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={gradId} x1="6" y1="4" x2="58" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6B56FF" />
          <stop offset="52%" stopColor="#533AFD" />
          <stop offset="100%" stopColor="#351FC4" />
        </linearGradient>
        <clipPath id={clipId}>
          <rect width="64" height="64" rx="15" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <rect width="64" height="64" fill={`url(#${gradId})`} />
        <path d="M0,45 L64,19 V64 H0 Z" fill="#FFFFFF" fillOpacity="0.06" />
        <path fill="#FFFFFF" fillRule="evenodd" d={BRAND_GLYPH_PATH} />
      </g>
    </svg>
  );
}

export function MenuIcon() {
  return (
    <svg
      className="menu-button-icon"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <line x1="4" y1="7" x2="20" y2="7" />
      <line x1="4" y1="12" x2="20" y2="12" />
      <line x1="4" y1="17" x2="14" y2="17" />
    </svg>
  );
}

export function NavItemIcon({ view }: { view: AppRoute['view'] }) {
  return (
    <svg
      className="nav-item-icon"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {view === 'applications' ? (
        <>
          <rect x="3" y="7" width="18" height="13" rx="2.5" />
          <path d="M8.5 7V5.2A1.7 1.7 0 0 1 10.2 3.5h3.6a1.7 1.7 0 0 1 1.7 1.7V7" />
          <path d="M3 12.5h18" />
        </>
      ) : view === 'drafts' || view === 'draftDetails' ? (
        <>
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
        </>
      ) : view === 'companies' ? (
        <>
          <path d="M4.5 21V5.5A2 2 0 0 1 6.5 3.5h11a2 2 0 0 1 2 2V21" />
          <path d="M2.5 21h19" />
          <path d="M9 8h2M13 8h2M9 12h2M13 12h2M10 21v-4.5h4V21" />
        </>
      ) : view === 'hrs' ? (
        <>
          <circle cx="9.5" cy="8.5" r="3.2" />
          <path d="M3.5 19.5c0-2.9 2.7-5.2 6-5.2s6 2.3 6 5.2" />
          <path d="M16.2 6.2a2.7 2.7 0 0 1 0 5.1" />
          <path d="M18 14.8c1.6.7 2.7 2.3 2.7 4.2" />
        </>
      ) : view === 'resumes' ? (
        <>
          <path d="M14 3.5H7A2.2 2.2 0 0 0 4.8 5.7v12.6A2.2 2.2 0 0 0 7 20.5h10a2.2 2.2 0 0 0 2.2-2.2V8.7Z" />
          <path d="M14 3.5v5.2h5.2" />
          <path d="M8.5 13h7M8.5 16.5h5" />
        </>
      ) : view === 'leetcode' ? (
        <>
          <path d="M8.5 8 3.5 12l5 4" />
          <path d="M15.5 8l5 4-5 4" />
          <path d="M13.5 5.5l-3 13" />
        </>
      ) : view === 'usefulLinks' ? (
        <>
          <path d="M10.2 13.8a4.2 4.2 0 0 0 6 .1l2.2-2.2a4.2 4.2 0 1 0-6-6L11.2 6.9" />
          <path d="M13.8 10.2a4.2 4.2 0 0 0-6-.1l-2.2 2.2a4.2 4.2 0 0 0 6 6l1.2-1.2" />
        </>
      ) : view === 'hackerNews' ? (
        <>
          <rect x="3.5" y="4.5" width="17" height="15" rx="2.2" />
          <path d="M7.5 9h9M7.5 12.8h9M7.5 16.5h5.2" />
        </>
      ) : (
        <>
          <rect x="3" y="4.5" width="18" height="4.2" rx="1.2" />
          <path d="M5 8.7v9.1A2.2 2.2 0 0 0 7.2 20h9.6a2.2 2.2 0 0 0 2.2-2.2V8.7" />
          <path d="M9.8 13h4.4" />
        </>
      )}
    </svg>
  );
}

export function AccountActionIcon({ kind }: { kind: 'drive' | 'download' | 'signOut' }) {
  return (
    <svg
      className="account-menu-icon"
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {kind === 'drive' ? (
        <>
          <path d="M3.5 7.5A2 2 0 0 1 5.5 5.5H9l2 2.5h7.5a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2Z" />
        </>
      ) : kind === 'download' ? (
        <>
          <path d="M12 4v11" />
          <path d="M7.5 10.5L12 15l4.5-4.5" />
          <path d="M4.5 19.5h15" />
        </>
      ) : (
        <>
          <path d="M10 4.5H6A2 2 0 0 0 4 6.5v11a2 2 0 0 0 2 2h4" />
          <path d="M15.5 8.5L19.5 12l-4 3.5" />
          <path d="M19.5 12H9.5" />
        </>
      )}
    </svg>
  );
}
