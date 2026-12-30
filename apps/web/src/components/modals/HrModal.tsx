import { useEffect, useState, type FormEvent } from 'react';
import { createHrContact } from '../../api/hrsApi.js';
import type { CompanyDto, HrContactDto } from '../../types/index.js';
import { cleanDraftContactValues } from '../../utils/hrContacts.js';
import { ContactValueListField } from '../common/ContactValueListField.js';
import { ModalDialog } from '../common/ModalDialog.js';

interface HrModalProps {
  open: boolean;
  companies: CompanyDto[];
  defaultCompanyId?: string;
  onClose: () => void;
  onCreated: (hr: HrContactDto) => void;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

export function HrModal({
  open,
  companies,
  defaultCompanyId = '',
  onClose,
  onCreated,
  onNotify
}: HrModalProps) {
  const [companyId, setCompanyId] = useState(defaultCompanyId);
  const [fullName, setFullName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [emails, setEmails] = useState<string[]>(['']);
  const [phones, setPhones] = useState<string[]>(['']);
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setCompanyId(defaultCompanyId);
    }
  }, [open, defaultCompanyId]);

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
      const cleanedEmails = cleanDraftContactValues(emails);
      const cleanedPhones = cleanDraftContactValues(phones);
      const created = await createHrContact({
        companyId: companyId || null,
        fullName: fullName.trim(),
        roleTitle: roleTitle.trim() || null,
        email: cleanedEmails[0] ?? null,
        emails: cleanedEmails,
        phone: cleanedPhones[0] ?? null,
        phones: cleanedPhones,
        linkedinUrl: linkedinUrl.trim() || null
      });
      setFullName('');
      setRoleTitle('');
      setEmails(['']);
      setPhones(['']);
      setLinkedinUrl('');
      onCreated(created);
      handleClose();
      onNotify(`Saved HR contact ${created.fullName}.`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to save HR contact.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog open={open} title="Add HR contact" onClose={handleClose}>
      <form className="dialog-form" onSubmit={handleSubmit} noValidate>
        {errorMessage ? (
          <div className="alert-error" role="alert">
            {errorMessage}
          </div>
        ) : null}

        <div className="field">
          <label htmlFor="dialog-hr-company">Company</label>
          <select
            id="dialog-hr-company"
            name="companyId"
            value={companyId}
            onChange={(e) => setCompanyId(e.target.value)}
          >
            <option value="">Independent / Unassigned</option>
            {companies.map((company) => (
              <option key={company.id} value={company.id}>
                {company.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="dialog-hr-name">
            Full Name <span aria-hidden="true">*</span>
          </label>
          <input
            id="dialog-hr-name"
            name="fullName"
            type="text"
            required
            autoFocus
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            data-error="dialog-hr-name-error"
          />
          <span id="dialog-hr-name-error" className="error-msg">
            Please enter the HR contact's full name.
          </span>
        </div>

        <div className="field">
          <label htmlFor="dialog-hr-role">Role Title</label>
          <input
            id="dialog-hr-role"
            name="roleTitle"
            type="text"
            placeholder="e.g. Talent Partner"
            value={roleTitle}
            onChange={(e) => setRoleTitle(e.target.value)}
          />
        </div>

        <ContactValueListField
          idPrefix="dialog-hr-email"
          namePrefix="emails"
          legend="Emails"
          itemLabel="Email"
          addLabel="+ Add email"
          type="email"
          autoComplete="email"
          placeholder="recruiter@company.com"
          values={emails}
          onChange={setEmails}
          errorMessage="Enter a valid email address."
        />

        <ContactValueListField
          idPrefix="dialog-hr-phone"
          namePrefix="phones"
          legend="Phones"
          itemLabel="Phone"
          addLabel="+ Add phone"
          type="tel"
          autoComplete="tel"
          placeholder="+91 98765 43210"
          values={phones}
          onChange={setPhones}
        />

        <div className="field">
          <label htmlFor="dialog-hr-linkedin">LinkedIn URL</label>
          <input
            id="dialog-hr-linkedin"
            name="linkedinUrl"
            type="url"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            value={linkedinUrl}
            onChange={(e) => setLinkedinUrl(e.target.value)}
            data-error="dialog-hr-linkedin-error"
          />
          <span id="dialog-hr-linkedin-error" className="error-msg">
            Enter a valid LinkedIn URL.
          </span>
        </div>

        <div className="dialog-actions">
          <button type="button" className="btn btn-outline" onClick={handleClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-stripe" disabled={submitting}>
            {submitting ? 'Saving...' : 'Save HR contact'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
