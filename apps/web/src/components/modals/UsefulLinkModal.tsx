import { useEffect, useId, useState, type FormEvent } from 'react';
import { createUsefulLink, updateUsefulLink } from '../../api/usefulLinksApi.js';
import type { UsefulLinkDto } from '../../types/index.js';
import { ModalDialog } from '../common/ModalDialog.js';

interface UsefulLinkModalProps {
  open: boolean;
  editingLink: UsefulLinkDto | null;
  parentLink: UsefulLinkDto | null;
  onClose: () => void;
  onSaved: () => void;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

function isValidHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function UsefulLinkModal({
  open,
  editingLink,
  parentLink,
  onClose,
  onSaved,
  onNotify
}: UsefulLinkModalProps) {
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const titleInputId = useId();
  const titleErrorId = useId();
  const urlInputId = useId();
  const urlErrorId = useId();

  useEffect(() => {
    if (!open) {
      return;
    }
    setTitle(editingLink?.title ?? '');
    setUrl(editingLink?.url ?? '');
    setErrorMessage(null);
  }, [open, editingLink, parentLink]);

  const handleClose = () => {
    setErrorMessage(null);
    onClose();
  };

  const isSubLink = Boolean(parentLink || editingLink?.parentId);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.checkValidity()) {
      form.reportValidity();
      const firstInvalid = form.querySelector(':invalid');
      if (firstInvalid instanceof HTMLElement) {
        firstInvalid.focus();
      }
      return;
    }

    const trimmedTitle = title.trim();
    const trimmedUrl = url.trim();
    if (!isValidHttpUrl(trimmedUrl)) {
      setErrorMessage('URL must start with http:// or https://.');
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      if (editingLink) {
        await updateUsefulLink(editingLink.id, { title: trimmedTitle, url: trimmedUrl });
        onNotify(`Updated ${isSubLink ? 'sub-link' : 'link'} "${trimmedTitle}".`);
      } else {
        await createUsefulLink({
          title: trimmedTitle,
          url: trimmedUrl,
          parentId: parentLink ? parentLink.id : null
        });
        onNotify(
          parentLink
            ? `Saved sub-link "${trimmedTitle}" under "${parentLink.title}".`
            : `Saved link "${trimmedTitle}".`
        );
      }
      onSaved();
      handleClose();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to save link.');
    } finally {
      setSubmitting(false);
    }
  };

  const modalTitle = editingLink
    ? isSubLink
      ? 'Edit sub-link'
      : 'Edit useful link'
    : parentLink
      ? 'Add sub-link'
      : 'Add useful link';

  return (
    <ModalDialog open={open} title={modalTitle} onClose={handleClose}>
      <form className="dialog-form" onSubmit={handleSubmit} noValidate>
        {parentLink && !editingLink ? (
          <p className="field-hint ul-parent-hint">
            Parent: <strong>{parentLink.title}</strong>
          </p>
        ) : null}

        {errorMessage ? (
          <div className="alert-error" role="alert">
            {errorMessage}
          </div>
        ) : null}

        <div className="field">
          <label htmlFor={titleInputId}>
            Title <span aria-hidden="true">*</span>
          </label>
          <input
            id={titleInputId}
            name="title"
            type="text"
            required
            data-autofocus
            placeholder={parentLink ? 'Indexing Guide' : 'PostgreSQL 19 Docs'}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            data-error={titleErrorId}
          />
          <span id={titleErrorId} className="error-msg">
            Please enter a title.
          </span>
        </div>

        <div className="field">
          <label htmlFor={urlInputId}>
            URL <span aria-hidden="true">*</span>
          </label>
          <input
            id={urlInputId}
            name="url"
            type="url"
            required
            placeholder="https://www.postgresql.org/docs/"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            data-error={urlErrorId}
          />
          <span id={urlErrorId} className="error-msg">
            Please enter a valid http:// or https:// URL.
          </span>
        </div>

        <div className="dialog-actions">
          <button type="button" className="btn btn-outline" onClick={handleClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-stripe" disabled={submitting}>
            {submitting
              ? 'Saving...'
              : editingLink
                ? 'Save changes'
                : parentLink
                  ? 'Save sub-link'
                  : 'Save link'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
