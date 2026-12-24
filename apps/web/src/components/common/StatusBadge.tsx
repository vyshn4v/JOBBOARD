import type { ApplicationStatus } from '../../types/index.js';

export function StatusBadge({ status }: { status: ApplicationStatus }) {
  return <span className={`status-tag status-${status}`}>{status.replaceAll('_', ' ')}</span>;
}
