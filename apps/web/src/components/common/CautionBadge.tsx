interface CautionBadgeProps {
  count?: number;
  label?: string;
}

export function CautionBadge({ count, label }: CautionBadgeProps) {
  const text =
    label ??
    (count !== undefined && count > 1 ? `Cautious (${count})` : 'Cautious');

  return (
    <span className="caution-badge">
      <svg
        width="12"
        height="12"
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
      <span>{text}</span>
    </span>
  );
}
