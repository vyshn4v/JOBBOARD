import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  fetchHrContact,
  setHrContactArchived,
  updateHrContact
} from '../api/hrsApi.js';
import { fetchCautiousMatches } from '../api/jobsApi.js';
import { CautionBadge } from '../components/common/CautionBadge.js';
import { CautionMatchesBanner } from '../components/common/CautionMatchesBanner.js';
import { ConfirmDialog } from '../components/common/ConfirmDialog.js';
import { ContactValueListField } from '../components/common/ContactValueListField.js';
import { StatusBadge } from '../components/common/StatusBadge.js';
import type { CautiousApplicationMatchDto, CompanyDto, HrContactDto } from '../types/index.js';
import { attachFormValidationAccessibility } from '../utils/formAccessibility.js';
import { getHrCompanies } from '../utils/hrCompanies.js';
import {
  cleanDraftContactValues,
  getHrEmails,
  getHrPhones,
  toDraftContactValues
} from '../utils/hrContacts.js';

interface HrDetailsPageProps {
  hrId: string;
  companies: CompanyDto[];
  onNavigate: (path: string) => void;
  onRefreshShared: () => Promise<void>;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

export function HrDetailsPage({
  hrId,
  companies,
  onNavigate,
  onRefreshShared,
  onNotify
}: HrDetailsPageProps) {
  const [hr, setHr] = useState<HrContactDto | null>(null);
  const [cautiousMatches, setCautiousMatches] = useState<CautiousApplicationMatchDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [editing, setEditing] = useState(false);
  const [editCompanyId, setEditCompanyId] = useState('');
  const [editFullName, setEditFullName] = useState('');
  const [editRoleTitle, setEditRoleTitle] = useState('');
  const [editEmails, setEditEmails] = useState<string[]>(['']);
  const [editPhones, setEditPhones] = useState<string[]>(['']);
  const [editLinkedinUrl, setEditLinkedinUrl] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [updatingArchive, setUpdatingArchive] = useState(false);
  const editFormRef = useRef<HTMLFormElement | null>(null);

  const syncEditForm = useCallback((data: HrContactDto) => {
    setEditCompanyId(data.companyId ?? '');
    setEditFullName(data.fullName);
    setEditRoleTitle(data.roleTitle ?? '');
    setEditEmails(toDraftContactValues(getHrEmails(data)));
    setEditPhones(toDraftContactValues(getHrPhones(data)));
    setEditLinkedinUrl(data.linkedinUrl ?? '');
    setEditNotes(data.notes ?? '');
  }, []);

  const loadHr = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const data = await fetchHrContact(hrId, signal);
        setHr(data);
        syncEditForm(data);
        if (data.cautiousApplicationCount > 0) {
          const matches = await fetchCautiousMatches({ hrIds: [data.id] }, signal);
          setCautiousMatches(matches);
        } else {
          setCautiousMatches([]);
        }
      } catch (error) {
        if (!signal?.aborted) {
          setErrorMessage(error instanceof Error ? error.message : 'Unable to load HR contact details.');
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [hrId, syncEditForm]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadHr(controller.signal);
    return () => controller.abort();
  }, [loadHr]);

  useEffect(() => {
    if (!editing || !editFormRef.current) {
      return;
    }
    return attachFormValidationAccessibility(editFormRef.current);
  }, [editing]);

  const handleEditSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!hr) {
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
    setEditError(null);
    setConfirmSaveOpen(true);
  };

  const handleConfirmUpdate = async () => {
    if (!hr) {
      return;
    }
    setSaving(true);
    setEditError(null);
    try {
      const cleanedEmails = cleanDraftContactValues(editEmails);
      const cleanedPhones = cleanDraftContactValues(editPhones);
      const updated = await updateHrContact(hr.id, {
        companyId: editCompanyId || null,
        fullName: editFullName.trim(),
        roleTitle: editRoleTitle.trim() || null,
        email: cleanedEmails[0] ?? null,
        emails: cleanedEmails,
        phone: cleanedPhones[0] ?? null,
        phones: cleanedPhones,
        linkedinUrl: editLinkedinUrl.trim() || null,
        notes: editNotes.trim() || null
      });
      setHr(updated);
      syncEditForm(updated);
      setConfirmSaveOpen(false);
      setEditing(false);
      await onRefreshShared();
      onNotify(`Updated HR contact ${updated.fullName}.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to update HR contact.';
      setConfirmSaveOpen(false);
      setEditError(message);
      onNotify(message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSetArchived = async (archived: boolean) => {
    if (!hr) {
      return;
    }
    setUpdatingArchive(true);
    try {
      const updated = await setHrContactArchived(hr.id, archived);
      setHr(updated);
      syncEditForm(updated);
      setArchiveOpen(false);
      await onRefreshShared();
      onNotify(
        archived
          ? `Archived HR contact ${updated.fullName}.`
          : `Restored ${updated.fullName} to HR contacts.`
      );
    } catch (error) {
      onNotify(
        error instanceof Error ? error.message : 'Unable to update archive status.',
        'error'
      );
    } finally {
      setUpdatingArchive(false);
    }
  };

  if (loading) {
    return (
      <section className="stripe-container narrow-container">
        <p className="loading-state">Loading HR contact details...</p>
      </section>
    );
  }

  if (errorMessage || !hr) {
    return (
      <section className="stripe-container narrow-container">
        <div className="breadcrumb-row">
          <a
            href="/hrs"
            className="accent-link"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/hrs');
            }}
          >
            ‹ Back to HR contacts
          </a>
        </div>
        <div className="alert-error" role="alert">
          {errorMessage ?? 'HR contact not found.'}
        </div>
      </section>
    );
  }

  const allHrCompanies = getHrCompanies(hr);
  const linkedCompanySummary =
    allHrCompanies.length > 0
      ? allHrCompanies.map((company) => company.name).join(', ')
      : 'Independent / Unassigned';
  const allHrEmails = getHrEmails(hr);
  const allHrPhones = getHrPhones(hr);
  const linkedApplications = hr.linkedApplications ?? [];

  return (
    <section className="stripe-container narrow-container">
      <div className="breadcrumb-row">
        <a
          href={hr.archivedAt ? '/archive' : '/hrs'}
          className="accent-link"
          onClick={(e) => {
            e.preventDefault();
            onNavigate(hr.archivedAt ? '/archive' : '/hrs');
          }}
        >
          {hr.archivedAt ? '‹ Back to archive' : '‹ Back to HR contacts'}
        </a>
        {hr.archivedAt ? (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={updatingArchive}
            onClick={() => handleSetArchived(false)}
          >
            {updatingArchive ? 'Restoring...' : 'Restore to active'}
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setArchiveOpen(true)}
          >
            Archive contact
          </button>
        )}
      </div>

      <div className="detail-hero">
        <div>
          <div className="caution-inline-row">
            <h1>{hr.fullName}</h1>
            {hr.cautiousApplicationCount > 0 ? (
              <CautionBadge count={hr.cautiousApplicationCount} />
            ) : null}
          </div>
          <p className="detail-sub">
            {hr.roleTitle || 'HR Contact'} • {linkedCompanySummary} •{' '}
            {hr.applicationCount}{' '}
            {hr.applicationCount === 1 ? 'application' : 'applications'}
            {hr.archivedAt ? ` • Archived ${hr.archivedAt.slice(0, 10)}` : ''}
          </p>
        </div>
      </div>

      <CautionMatchesBanner
        heading={
          cautiousMatches.length === 1
            ? '1 cautious application linked to this HR contact'
            : `${cautiousMatches.length} cautious applications linked to this HR contact`
        }
        description="Selecting this HR contact on a new application will remind you about these flagged experiences."
        matches={cautiousMatches}
        highlightMatchedHrs={false}
        onNavigate={onNavigate}
      />

      <div className="stripe-grid-cards">
        <article className="grid-panel span-two">
          <div className="panel-head-row">
            <h2>HR contact details</h2>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => {
                if (editing) {
                  syncEditForm(hr);
                  setEditError(null);
                  setEditing(false);
                } else {
                  setEditError(null);
                  setEditing(true);
                }
              }}
            >
              {editing ? 'Cancel edit' : 'Edit details'}
            </button>
          </div>

          {!editing ? (
            <dl className="detail-dl">
              <dt>Full Name</dt>
              <dd>{hr.fullName}</dd>
              <dt>Role Title</dt>
              <dd>{hr.roleTitle || '—'}</dd>
              <dt>Primary Company</dt>
              <dd>
                {hr.companyId && hr.companyName ? (
                  <button
                    type="button"
                    className="role-link-btn"
                    onClick={() => onNavigate(`/companies/${hr.companyId}`)}
                  >
                    {hr.companyName}
                  </button>
                ) : (
                  'Independent / Unassigned'
                )}
              </dd>
              <dt>All Companies</dt>
              <dd>
                {allHrCompanies.length > 0 ? (
                  <div className="tag-list">
                    {allHrCompanies.map((company) => (
                      <button
                        key={company.id}
                        type="button"
                        className={`stripe-tag company-tag-btn${
                          company.cautiousApplicationCount > 0 ? ' caution-company-tag' : ''
                        }`}
                        onClick={() => onNavigate(`/companies/${company.id}`)}
                      >
                        {company.name}
                        {company.applicationCount > 0
                          ? ` (${company.applicationCount})`
                          : ''}
                      </button>
                    ))}
                  </div>
                ) : (
                  '—'
                )}
              </dd>
              <dt>Emails</dt>
              <dd>
                {allHrEmails.length > 0 ? (
                  <div className="contact-value-stack">
                    {allHrEmails.map((email) => (
                      <span key={email}>{email}</span>
                    ))}
                  </div>
                ) : (
                  '—'
                )}
              </dd>
              <dt>Phones</dt>
              <dd>
                {allHrPhones.length > 0 ? (
                  <div className="contact-value-stack tabular-cell">
                    {allHrPhones.map((phone) => (
                      <span key={phone}>{phone}</span>
                    ))}
                  </div>
                ) : (
                  '—'
                )}
              </dd>
              <dt>LinkedIn</dt>
              <dd>
                {hr.linkedinUrl ? (
                  <a className="stripe-link" href={hr.linkedinUrl} target="_blank" rel="noreferrer">
                    {hr.linkedinUrl}
                  </a>
                ) : (
                  '—'
                )}
              </dd>
              <dt>Notes</dt>
              <dd>{hr.notes || '—'}</dd>
            </dl>
          ) : (
            <form
              ref={editFormRef}
              className="dialog-form"
              onSubmit={handleEditSubmit}
              noValidate
            >
              <p className="field-hint">Fields marked * are required.</p>
              {editError ? (
                <div className="alert-error" role="alert">
                  {editError}
                </div>
              ) : null}
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="edit-hr-name">
                    Full Name <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="edit-hr-name"
                    name="fullName"
                    type="text"
                    required
                    value={editFullName}
                    onChange={(e) => setEditFullName(e.target.value)}
                    data-error="edit-hr-name-error"
                  />
                  <span id="edit-hr-name-error" className="error-msg">
                    Error: Full name is required.
                  </span>
                </div>
                <div className="field">
                  <label htmlFor="edit-hr-company">Company</label>
                  <select
                    id="edit-hr-company"
                    name="companyId"
                    value={editCompanyId}
                    onChange={(e) => setEditCompanyId(e.target.value)}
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
                  <label htmlFor="edit-hr-role">Role Title</label>
                  <input
                    id="edit-hr-role"
                    name="roleTitle"
                    type="text"
                    value={editRoleTitle}
                    onChange={(e) => setEditRoleTitle(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="edit-hr-linkedin">LinkedIn URL</label>
                  <input
                    id="edit-hr-linkedin"
                    name="linkedinUrl"
                    type="url"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={editLinkedinUrl}
                    onChange={(e) => setEditLinkedinUrl(e.target.value)}
                    data-error="edit-hr-linkedin-error"
                  />
                  <span id="edit-hr-linkedin-error" className="error-msg">
                    Error: Enter a valid URL starting with http:// or https://.
                  </span>
                </div>
                <ContactValueListField
                  idPrefix="edit-hr-email"
                  namePrefix="emails"
                  legend="Emails"
                  itemLabel="Email"
                  addLabel="+ Add email"
                  type="email"
                  autoComplete="email"
                  placeholder="recruiter@company.com"
                  values={editEmails}
                  onChange={setEditEmails}
                  errorMessage="Error: Enter a valid email address."
                />
                <ContactValueListField
                  idPrefix="edit-hr-phone"
                  namePrefix="phones"
                  legend="Phones"
                  itemLabel="Phone"
                  addLabel="+ Add phone"
                  type="tel"
                  autoComplete="tel"
                  placeholder="+91 98765 43210"
                  values={editPhones}
                  onChange={setEditPhones}
                />
              </div>
              <div className="field">
                <label htmlFor="edit-hr-notes">Notes</label>
                <textarea
                  id="edit-hr-notes"
                  name="notes"
                  rows={3}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                />
              </div>
              <div className="inline-actions">
                <button type="submit" className="btn btn-stripe btn-sm" disabled={saving}>
                  {saving ? 'Saving...' : 'Save changes'}
                </button>
              </div>
            </form>
          )}
        </article>

        <article className="grid-panel span-two">
          <h2>Linked applications</h2>
          {linkedApplications.length > 0 ? (
            linkedApplications.map((app) => (
              <div key={app.id} className="hr-detail-item">
                <div>
                  <div className="caution-inline-row">
                    <button
                      type="button"
                      className="role-link-btn"
                      onClick={() => onNavigate(`/jobs/${app.id}`)}
                    >
                      {app.jobTitle}
                    </button>
                    <StatusBadge status={app.status} />
                    {app.cautionedAt ? <CautionBadge /> : null}
                    {app.archivedAt ? <span className="stripe-tag">Archived</span> : null}
                  </div>
                  <div className="role-sub">
                    <button
                      type="button"
                      className="role-link-btn"
                      onClick={() => onNavigate(`/companies/${app.companyId}`)}
                    >
                      {app.companyName}
                    </button>{' '}
                    • Applied {app.appliedAt}
                  </div>
                  {app.cautionedAt && app.cautionReason ? (
                    <p className="detail-caution-note">{app.cautionReason}</p>
                  ) : null}
                </div>
                <button
                  type="button"
                  className="btn-link"
                  aria-label={`View details for ${app.jobTitle} at ${app.companyName}`}
                  onClick={() => onNavigate(`/jobs/${app.id}`)}
                >
                  View details <span aria-hidden="true">›</span>
                </button>
              </div>
            ))
          ) : (
            <p className="detail-sub">No applications linked to this HR contact yet.</p>
          )}
        </article>
      </div>

      <ConfirmDialog
        open={confirmSaveOpen}
        title="Confirm HR contact update?"
        description={
          <>
            Save updated details for <strong>{editFullName.trim()}</strong>?
          </>
        }
        confirmLabel="Update contact"
        busyLabel="Updating..."
        busy={saving}
        onCancel={() => setConfirmSaveOpen(false)}
        onConfirm={handleConfirmUpdate}
      />

      <ConfirmDialog
        open={archiveOpen}
        title="Archive HR contact?"
        description={
          <>
            Move <strong>{hr.fullName}</strong> to the Archive section? Existing application
            records keep their reference intact.
          </>
        }
        confirmLabel="Archive contact"
        busyLabel="Archiving..."
        busy={updatingArchive}
        onCancel={() => setArchiveOpen(false)}
        onConfirm={() => handleSetArchived(true)}
      />
    </section>
  );
}
