import { useEffect, useId, useState, type FormEvent } from 'react';
import {
  LEETCODE_STATUSES,
  LEETCODE_TRACKS,
  type LeetCodeQuestionDto,
  type LeetCodeStatus,
  type LeetCodeTrack
} from '../../types/index.js';
import { formatStatusLabel } from '../leetcode/leetcodeHelpers.js';
import { ModalDialog } from '../common/ModalDialog.js';

interface LeetCodeNotesModalProps {
  question: LeetCodeQuestionDto | null;
  busy: boolean;
  onClose: () => void;
  onSave: (
    questionId: string,
    updates: {
      status: LeetCodeStatus;
      track: LeetCodeTrack;
      notes: string | null;
    }
  ) => Promise<void>;
}

export function LeetCodeNotesModal({
  question,
  busy,
  onClose,
  onSave
}: LeetCodeNotesModalProps) {
  const [status, setStatus] = useState<LeetCodeStatus>('TODO');
  const [track, setTrack] = useState<LeetCodeTrack>('JS');
  const [notes, setNotes] = useState('');

  const statusId = useId();
  const trackId = useId();
  const notesId = useId();

  useEffect(() => {
    if (!question) {
      return;
    }
    setStatus(question.status);
    setTrack(question.track);
    setNotes(question.notes ?? '');
  }, [question]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!question) {
      return;
    }
    const trimmed = notes.trim();
    await onSave(question.id, {
      status,
      track,
      notes: trimmed.length > 0 ? trimmed : null
    });
  };

  return (
    <ModalDialog
      open={Boolean(question)}
      title={question ? `Edit: ${question.title}` : 'Edit Question'}
      onClose={onClose}
    >
      <form className="dialog-form" onSubmit={handleSubmit}>
        <div className="form-grid">
          <div className="field">
            <label htmlFor={statusId}>Status</label>
            <select
              id={statusId}
              value={status}
              onChange={(event) => setStatus(event.target.value as LeetCodeStatus)}
            >
              {LEETCODE_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {formatStatusLabel(value)}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor={trackId}>Track</label>
            <select
              id={trackId}
              value={track}
              onChange={(event) => setTrack(event.target.value as LeetCodeTrack)}
            >
              {LEETCODE_TRACKS.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field">
          <label htmlFor={notesId}>Practice Notes</label>
          <textarea
            id={notesId}
            rows={4}
            maxLength={2000}
            data-autofocus="true"
            placeholder="Time/space complexity, edge cases, approach notes..."
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
        </div>

        <div className="dialog-actions">
          <button
            type="button"
            className="btn btn-outline"
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </button>
          <button type="submit" className="btn btn-stripe" disabled={busy}>
            {busy ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
