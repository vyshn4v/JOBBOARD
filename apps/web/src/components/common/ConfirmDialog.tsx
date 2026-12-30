import type { ReactNode } from 'react';
import { ModalDialog } from './ModalDialog.js';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: ReactNode;
  confirmLabel?: string;
  confirmVariant?: 'primary' | 'danger';
  busyLabel?: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  confirmVariant = 'primary',
  busyLabel = 'Saving...',
  busy = false,
  onCancel,
  onConfirm
}: ConfirmDialogProps) {
  return (
    <ModalDialog open={open} title={title} onClose={onCancel}>
      <p className="detail-sub">{description}</p>
      <div className="dialog-actions">
        <button
          type="button"
          className="btn btn-outline"
          autoFocus
          data-autofocus="true"
          disabled={busy}
          onClick={onCancel}
        >
          Cancel
        </button>
        <button
          type="button"
          className={confirmVariant === 'danger' ? 'btn btn-danger' : 'btn btn-stripe'}
          disabled={busy}
          onClick={onConfirm}
        >
          {busy ? busyLabel : confirmLabel}
        </button>
      </div>
    </ModalDialog>
  );
}
