import { useEffect, useState, type FormEvent } from 'react';
import { setJobApplicationCaution } from '../../api/jobsApi.js';
import type { JobApplicationDetailDto } from '../../types/index.js';
import { ModalDialog } from '../common/ModalDialog.js';

interface CautionModalProps {
  open: boolean;
  jobId: string;
  jobTitle: string;
  companyName: string;
  isCurrentlyCautious: boolean;
  initialReason: string | null;
  onClose: () => void;
  onUpdated: (updated: JobApplicationDetailDto) => Promise<void> | void;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

export function CautionModal({
  open,
  jobId,
  jobTitle,
  companyName,
  isCurrentlyCautious,
  initialReason,
  onClose,
  onUpdated,
  onNotify
}: CautionModalProps) {
  const [reason, setReason] = useState(initialReason ?? '');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setReason(initialReason ?? '');
      setErrorMessage(null);
    }
  }, [open, initialReason]);

  const handleClose = () => {
    setErrorMessage(null);
    onClose();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    try {
      const updated = await setJobApplicationCaution(jobId, {
        cautious: true,
        reason: reason.trim() || null
      });
      await onUpdated(updated);
      handleClose();
      onNotify(
        isCurrentlyCautious
          ? `Updated caution details for ${jobTitle}.`
          : `Marked ${jobTitle} at ${companyName} as cautious.`
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to save caution status.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      title={isCurrentlyCautious ? 'Edit caution details' : 'Mark application as cautious'}
      onClose={handleClose}
    >
      <form className="dialog-form" onSubmit={handleSubmit} noValidate>
        <p className="detail-sub">
          Flagging <strong>{jobTitle}</strong> at <strong>{companyName}</strong> will warn you
          whenever you apply to this company again or select its linked HR contacts.
        </p>

        {errorMessage ? (
          <div className="alert-error" role="alert">
            {errorMessage}
          </div>
        ) : null}

        <div className="field">
          <label htmlFor="caution-reason-input">Reason (optional)</label>
          <span id="caution-reason-hint" className="field-hint">
            Record what felt unhealthy so you remember it later ({reason.length}/1000).
          </span>
          <textarea
            id="caution-reason-input"
            name="reason"
            rows={4}
            maxLength={1000}
            autoFocus
            data-autofocus="true"
            aria-describedby="caution-reason-hint"
            placeholder="e.g. Unpaid take-home assignment, pushy HR call, vague salary, unhealthy interview vibe..."
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </div>

        <div className="dialog-actions">
          <button
            type="button"
            className="btn btn-outline"
            disabled={submitting}
            onClick={handleClose}
          >
            Cancel
          </button>
          <button type="submit" className="btn btn-caution-solid" disabled={submitting}>
            {submitting
              ? 'Saving...'
              : isCurrentlyCautious
                ? 'Save reason'
                : 'Mark as cautious'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
