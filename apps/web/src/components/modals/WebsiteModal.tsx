import { useState, type FormEvent } from 'react';
import { addCompanyWebsite } from '../../api/companiesApi.js';
import { WEBSITE_LABELS, type CompanyWebsiteDto } from '../../types/index.js';
import { ModalDialog } from '../common/ModalDialog.js';

interface WebsiteModalProps {
  open: boolean;
  companyId: string | null;
  companyName: string;
  onClose: () => void;
  onAdded: (companyId: string, website: CompanyWebsiteDto) => void;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

export function WebsiteModal({
  open,
  companyId,
  companyName,
  onClose,
  onAdded,
  onNotify
}: WebsiteModalProps) {
  const [url, setUrl] = useState('');
  const [label, setLabel] = useState<string>('careers');
  const [isPrimary, setIsPrimary] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleClose = () => {
    setErrorMessage(null);
    onClose();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!companyId) {
      return;
    }

    const form = event.currentTarget;
    if (!form.checkValidity()) {
      form.reportValidity();
      const firstInvalid = form.querySelector(':invalid');
      if (firstInvalid instanceof HTMLElement) {
        firstInvalid.focus();
      }
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      const created = await addCompanyWebsite(companyId, {
        url: url.trim(),
        label,
        isPrimary
      });
      setUrl('');
      setLabel('careers');
      setIsPrimary(false);
      onAdded(companyId, created);
      handleClose();
      onNotify(`Added website to ${companyName}.`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to add website.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      title={companyName ? `Add website — ${companyName}` : 'Add website'}
      onClose={handleClose}
    >
      <form className="dialog-form" onSubmit={handleSubmit} noValidate>
        {errorMessage ? (
          <div className="alert-error" role="alert">
            {errorMessage}
          </div>
        ) : null}

        <div className="field">
          <label htmlFor="dialog-website-url">
            Website URL <span aria-hidden="true">*</span>
          </label>
          <input
            id="dialog-website-url"
            name="url"
            type="url"
            required
            autoFocus
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="https://careers.company.com"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            data-error="dialog-website-url-error"
          />
          <span id="dialog-website-url-error" className="error-msg">
            Enter a valid URL starting with https:// or http://.
          </span>
        </div>

        <div className="field">
          <label htmlFor="dialog-website-label">Label</label>
          <select
            id="dialog-website-label"
            name="label"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          >
            {WEBSITE_LABELS.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        <label className="hr-option">
          <input
            type="checkbox"
            checked={isPrimary}
            onChange={(e) => setIsPrimary(e.target.checked)}
          />
          <span>Set as primary website for {companyName || 'this company'}</span>
        </label>

        <div className="dialog-actions">
          <button type="button" className="btn btn-outline" onClick={handleClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-stripe" disabled={submitting}>
            {submitting ? 'Saving...' : 'Add website'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
