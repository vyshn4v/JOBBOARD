import { useState, type FormEvent } from 'react';
import { createCompany } from '../../api/companiesApi.js';
import type { CompanyDto } from '../../types/index.js';
import { ModalDialog } from '../common/ModalDialog.js';

interface CompanyModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (company: CompanyDto) => void;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

export function CompanyModal({ open, onClose, onCreated, onNotify }: CompanyModalProps) {
  const [name, setName] = useState('');
  const [industry, setIndustry] = useState('');
  const [location, setLocation] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleClose = () => {
    setErrorMessage(null);
    onClose();
  };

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

    setSubmitting(true);
    setErrorMessage(null);
    try {
      const created = await createCompany({
        name: name.trim(),
        industry: industry.trim() || null,
        location: location.trim() || null,
        websiteUrl: websiteUrl.trim() || null
      });
      setName('');
      setIndustry('');
      setLocation('');
      setWebsiteUrl('');
      onCreated(created);
      handleClose();
      onNotify(`Saved company ${created.name}.`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to save company.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog open={open} title="Add company" onClose={handleClose}>
      <form className="dialog-form" onSubmit={handleSubmit} noValidate>
        {errorMessage ? (
          <div className="alert-error" role="alert">
            {errorMessage}
          </div>
        ) : null}

        <div className="field">
          <label htmlFor="dialog-company-name">
            Company Name <span aria-hidden="true">*</span>
          </label>
          <input
            id="dialog-company-name"
            name="name"
            type="text"
            required
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            data-error="dialog-company-name-error"
          />
          <span id="dialog-company-name-error" className="error-msg">
            Please enter the company name.
          </span>
        </div>

        <div className="field">
          <label htmlFor="dialog-company-industry">Industry</label>
          <input
            id="dialog-company-industry"
            name="industry"
            type="text"
            value={industry}
            onChange={(e) => setIndustry(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="dialog-company-location">Location</label>
          <input
            id="dialog-company-location"
            name="location"
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="dialog-company-website">Company Website URL</label>
          <input
            id="dialog-company-website"
            name="websiteUrl"
            type="url"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="https://example.com"
            value={websiteUrl}
            onChange={(e) => setWebsiteUrl(e.target.value)}
            data-error="dialog-company-website-error"
          />
          <span id="dialog-company-website-error" className="error-msg">
            Enter a valid URL starting with https:// or http://.
          </span>
        </div>

        <div className="dialog-actions">
          <button type="button" className="btn btn-outline" onClick={handleClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-stripe" disabled={submitting}>
            {submitting ? 'Saving...' : 'Save company'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
