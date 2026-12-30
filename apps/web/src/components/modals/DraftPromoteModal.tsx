import { useEffect, useState, type FormEvent } from 'react';
import { promoteDraftJobApplication } from '../../api/jobsApi.js';
import {
  APPLICATION_STATUSES,
  type ApplicationStatus,
  type JobApplicationDetailDto
} from '../../types/index.js';
import { ModalDialog } from '../common/ModalDialog.js';

interface DraftPromoteModalProps {
  open: boolean;
  detail: JobApplicationDetailDto;
  onClose: () => void;
  onPromoted: (promoted: JobApplicationDetailDto) => Promise<void> | void;
}

export function DraftPromoteModal({
  open,
  detail,
  onClose,
  onPromoted
}: DraftPromoteModalProps) {
  const [promoteStatus, setPromoteStatus] = useState<ApplicationStatus>(
    detail.status === 'SAVED' ? 'APPLIED' : detail.status
  );
  const [promoteAppliedAt, setPromoteAppliedAt] = useState(detail.appliedAt);
  const [promoting, setPromoting] = useState(false);
  const [promoteError, setPromoteError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    setPromoteError(null);
    setPromoteStatus(detail.status === 'SAVED' ? 'APPLIED' : detail.status);
    setPromoteAppliedAt(detail.appliedAt);
  }, [open, detail.status, detail.appliedAt]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPromoting(true);
    setPromoteError(null);
    try {
      const promoted = await promoteDraftJobApplication(detail.id, {
        status: promoteStatus,
        appliedAt: promoteAppliedAt
      });
      await onPromoted(promoted);
    } catch (error) {
      setPromoteError(
        error instanceof Error ? error.message : 'Unable to move draft to Applications.'
      );
    } finally {
      setPromoting(false);
    }
  };

  return (
    <ModalDialog open={open} title="Move draft to Applications" onClose={onClose}>
      <form className="dialog-form" onSubmit={handleSubmit}>
        <p className="detail-sub">
          Confirm the initial live status and applied date for{' '}
          <strong>{detail.jobTitle}</strong> at <strong>{detail.company.name}</strong>.
        </p>
        {detail.resume ? (
          <p className="field-hint">
            Resume: {detail.resume.title} (v{detail.resume.version} • {detail.resume.fileName})
          </p>
        ) : null}
        {promoteError ? (
          <div className="alert-error" role="alert">
            {promoteError}
          </div>
        ) : null}
        <div className="field">
          <label htmlFor="promote-status-select">Status in Applications</label>
          <select
            id="promote-status-select"
            value={promoteStatus}
            data-autofocus="true"
            onChange={(e) => setPromoteStatus(e.target.value as ApplicationStatus)}
          >
            {APPLICATION_STATUSES.map((item) => (
              <option key={item} value={item}>
                {item.replaceAll('_', ' ')}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="promote-applied-date">Applied Date</label>
          <input
            id="promote-applied-date"
            type="date"
            required
            value={promoteAppliedAt}
            onChange={(e) => setPromoteAppliedAt(e.target.value)}
          />
        </div>
        <div className="dialog-actions">
          <button
            type="button"
            className="btn btn-outline"
            disabled={promoting}
            onClick={onClose}
          >
            Cancel
          </button>
          <button type="submit" className="btn btn-stripe" disabled={promoting}>
            {promoting ? 'Moving...' : 'Confirm & move ›'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
