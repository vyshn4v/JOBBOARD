import type {
  LeetCodeDifficulty,
  LeetCodeStatus,
  LeetCodeTrack,
  LeetCodeUrgency
} from '../../types/index.js';

export function formatDifficultyLabel(difficulty: LeetCodeDifficulty): string {
  if (difficulty === 'EASY') {
    return 'Low';
  }
  if (difficulty === 'MEDIUM') {
    return 'Medium';
  }
  return 'High';
}

export function formatStatusLabel(status: LeetCodeStatus): string {
  if (status === 'TODO') {
    return 'To Do';
  }
  if (status === 'ATTEMPTED') {
    return 'Attempted';
  }
  return 'Solved';
}

export function formatUrgencyLabel(urgency: LeetCodeUrgency): string {
  if (urgency === 'TODAY') {
    return 'Today';
  }
  if (urgency === 'DELAYED') {
    return 'Delayed';
  }
  if (urgency === 'TOO_DELAYED') {
    return 'Too Delayed';
  }
  return 'Done';
}

export function getUrgencyRowClass(urgency: LeetCodeUrgency): string {
  if (urgency === 'TODAY') {
    return 'lc-row-today';
  }
  if (urgency === 'DELAYED') {
    return 'lc-row-delayed';
  }
  if (urgency === 'TOO_DELAYED') {
    return 'lc-row-too-delayed';
  }
  return 'lc-row-solved';
}

export function formatProblemUrl(titleSlug: string): string {
  return `https://leetcode.com/problems/${encodeURIComponent(titleSlug)}/`;
}

export function formatSyncDateTime(iso: string | null): string {
  if (!iso) {
    return 'Never';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short'
  });
}

export function formatSolvedDate(solvedAt: string | null, fallbackDate: string): string {
  if (!solvedAt) {
    return fallbackDate;
  }
  const date = new Date(solvedAt);
  if (Number.isNaN(date.getTime())) {
    return fallbackDate;
  }
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function DifficultyBadge({ difficulty }: { difficulty: LeetCodeDifficulty }) {
  return (
    <span className={`lc-badge lc-diff-${difficulty}`}>
      {formatDifficultyLabel(difficulty)}
    </span>
  );
}

export function TrackBadge({ track }: { track: LeetCodeTrack }) {
  return <span className={`lc-badge lc-track-${track}`}>{track}</span>;
}

export function LeetCodeStatusBadge({ status }: { status: LeetCodeStatus }) {
  return (
    <span className={`status-tag lc-status-${status}`}>
      {formatStatusLabel(status)}
    </span>
  );
}

export function UrgencyDateBadge({
  urgency,
  assignedDate,
  solvedAt
}: {
  urgency: LeetCodeUrgency;
  assignedDate: string;
  solvedAt?: string | null | undefined;
}) {
  const displayDate =
    urgency === 'SOLVED' ? formatSolvedDate(solvedAt ?? null, assignedDate) : assignedDate;
  const titleText =
    urgency === 'SOLVED' && solvedAt
      ? `Completed: ${formatSyncDateTime(solvedAt)}`
      : undefined;

  return (
    <div className="lc-date-cell" {...(titleText ? { title: titleText } : {})}>
      {urgency !== 'SOLVED' ? (
        <span className={`lc-badge lc-urgency-${urgency}`}>
          {formatUrgencyLabel(urgency)}
        </span>
      ) : null}
      <span className="lc-date-text">{displayDate}</span>
    </div>
  );
}
