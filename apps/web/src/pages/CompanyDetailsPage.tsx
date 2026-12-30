import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  deleteCompanyWebsite,
  fetchCompany,
  setCompanyArchived,
  updateCompany
} from '../api/companiesApi.js';
import { fetchCautiousMatches } from '../api/jobsApi.js';
import { CautionBadge } from '../components/common/CautionBadge.js';
import { CautionMatchesBanner } from '../components/common/CautionMatchesBanner.js';
import { ConfirmDialog } from '../components/common/ConfirmDialog.js';
import { LocationPicker } from '../components/common/LocationPicker.js';
import { WebsiteModal } from '../components/modals/WebsiteModal.js';
import type { CautiousApplicationMatchDto, CompanyDto, HrContactDto } from '../types/index.js';
import { attachFormValidationAccessibility } from '../utils/formAccessibility.js';
import { isHrLinkedToCompany } from '../utils/hrCompanies.js';
import { getHrEmails, getHrPhones } from '../utils/hrContacts.js';

interface CompanyDetailsPageProps {
  companyId: string;
  allHrs: HrContactDto[];
  onNavigate: (path: string) => void;
  onRefreshShared: () => Promise<void>;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

function formatHostPath(url: string): string {
  return url.replace(/^https?:\/\//, '').replace(/\/$/, '');
}

export function CompanyDetailsPage({
  companyId,
  allHrs,
  onNavigate,
  onRefreshShared,
  onNotify
}: CompanyDetailsPageProps) {
  const [company, setCompany] = useState<CompanyDto | null>(null);
  const [cautiousMatches, setCautiousMatches] = useState<CautiousApplicationMatchDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editIndustry, setEditIndustry] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [addWebsiteOpen, setAddWebsiteOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [updatingArchive, setUpdatingArchive] = useState(false);
  const editFormRef = useRef<HTMLFormElement | null>(null);

  const syncEditForm = useCallback((data: CompanyDto) => {
    setEditName(data.name);
    setEditIndustry(data.industry ?? '');
    setEditLocation(data.location ?? '');
    setEditNotes(data.notes ?? '');
  }, []);

  const loadCompany = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const data = await fetchCompany(companyId, signal);
        setCompany(data);
        syncEditForm(data);
        if (data.cautiousApplicationCount > 0) {
          const matches = await fetchCautiousMatches({ companyId: data.id }, signal);
          setCautiousMatches(matches);
        } else {
          setCautiousMatches([]);
        }
      } catch (error) {
        if (!signal?.aborted) {
          setErrorMessage(error instanceof Error ? error.message : 'Unable to load company details.');
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [companyId, syncEditForm]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadCompany(controller.signal);
    return () => controller.abort();
  }, [loadCompany]);

  useEffect(() => {
    if (!editing || !editFormRef.current) {
      return;
    }
    return attachFormValidationAccessibility(editFormRef.current);
  }, [editing]);

  const linkedHrs = useMemo(
    () => allHrs.filter((hr) => isHrLinkedToCompany(hr, companyId)),
    [allHrs, companyId]
  );

  const handleEditSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!company) {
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
    if (!company) {
      return;
    }
    setSaving(true);
    setEditError(null);
    try {
      const updated = await updateCompany(company.id, {
        name: editName.trim(),
        industry: editIndustry.trim() || null,
        location: editLocation.trim() || null,
        notes: editNotes.trim() || null
      });
      setCompany(updated);
      syncEditForm(updated);
      setConfirmSaveOpen(false);
      setEditing(false);
      await onRefreshShared();
      onNotify(`Updated company ${updated.name}.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to update company.';
      setConfirmSaveOpen(false);
      setEditError(message);
      onNotify(message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteWebsite = async (websiteId: string, url: string) => {
    try {
      await deleteCompanyWebsite(websiteId);
      await loadCompany();
      await onRefreshShared();
      onNotify(`Removed ${formatHostPath(url)}.`);
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Unable to remove website.', 'error');
    }
  };

  const handleSetArchived = async (archived: boolean) => {
    if (!company) {
      return;
    }
    setUpdatingArchive(true);
    try {
      const updated = await setCompanyArchived(company.id, archived);
      setCompany(updated);
      syncEditForm(updated);
      setArchiveOpen(false);
      await onRefreshShared();
      onNotify(
        archived
          ? `Archived company ${updated.name}.`
          : `Restored ${updated.name} to companies.`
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
        <p className="loading-state">Loading company details...</p>
      </section>
    );
  }

  if (errorMessage || !company) {
    return (
      <section className="stripe-container narrow-container">
        <div className="breadcrumb-row">
          <a
            href="/companies"
            className="accent-link"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/companies');
            }}
          >
            ‹ Back to companies
          </a>
        </div>
        <div className="alert-error" role="alert">
          {errorMessage ?? 'Company not found.'}
        </div>
      </section>
    );
  }

  return (
    <section className="stripe-container narrow-container">
      <div className="breadcrumb-row">
        <a
          href={company.archivedAt ? '/archive' : '/companies'}
          className="accent-link"
          onClick={(e) => {
            e.preventDefault();
            onNavigate(company.archivedAt ? '/archive' : '/companies');
          }}
        >
          {company.archivedAt ? '‹ Back to archive' : '‹ Back to companies'}
        </a>
        {company.archivedAt ? (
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
            Archive company
          </button>
        )}
      </div>

      <div className="detail-hero">
        <div>
          <div className="caution-inline-row">
            <h1>{company.name}</h1>
            {company.cautiousApplicationCount > 0 ? (
              <CautionBadge count={company.cautiousApplicationCount} />
            ) : null}
          </div>
          <p className="detail-sub">
            {company.industry || 'No industry'} • {company.location || 'No location'} •{' '}
            {company.applicationCount}{' '}
            {company.applicationCount === 1 ? 'application' : 'applications'}
            {company.archivedAt ? ` • Archived ${company.archivedAt.slice(0, 10)}` : ''}
          </p>
        </div>
      </div>

      <CautionMatchesBanner
        heading={
          cautiousMatches.length === 1
            ? '1 cautious application recorded for this company'
            : `${cautiousMatches.length} cautious applications recorded for this company`
        }
        description="These flagged applications will warn you whenever you log a new application for this company."
        matches={cautiousMatches}
        onNavigate={onNavigate}
      />

      <div className="stripe-grid-cards">
        <article className="grid-panel">
          <div className="panel-head-row">
            <h2>Company overview</h2>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => {
                if (editing) {
                  syncEditForm(company);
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
              <dt>Name</dt>
              <dd>{company.name}</dd>
              <dt>Industry</dt>
              <dd>{company.industry || '—'}</dd>
              <dt>Location</dt>
              <dd>{company.location || '—'}</dd>
              <dt>Notes</dt>
              <dd>{company.notes || '—'}</dd>
              <dt>HR Contacts</dt>
              <dd>{company.hrCount}</dd>
              <dt>Applications</dt>
              <dd>{company.applicationCount}</dd>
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
              <div className="field">
                <label htmlFor="edit-company-name">
                  Company Name <span aria-hidden="true">*</span>
                </label>
                <input
                  id="edit-company-name"
                  name="name"
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  data-error="edit-company-name-error"
                />
                <span id="edit-company-name-error" className="error-msg">
                  Error: Company name is required.
                </span>
              </div>
              <div className="field">
                <label htmlFor="edit-company-industry">Industry</label>
                <input
                  id="edit-company-industry"
                  name="industry"
                  type="text"
                  value={editIndustry}
                  onChange={(e) => setEditIndustry(e.target.value)}
                />
              </div>
              <LocationPicker
                idPrefix="edit-company-location"
                legend="Location"
                value={editLocation}
                onChange={setEditLocation}
                compact
              />
              <div className="field">
                <label htmlFor="edit-company-notes">Notes</label>
                <textarea
                  id="edit-company-notes"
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

        <article className="grid-panel">
          <div className="panel-head-row">
            <h2>Websites</h2>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setAddWebsiteOpen(true)}
            >
              + Add website
            </button>
          </div>
          {company.websites.length > 0 ? (
            <div className="tag-list">
              {company.websites.map((site) => (
                <span key={site.id} className="stripe-tag">
                  <a href={site.url} target="_blank" rel="noreferrer">
                    {site.label}: {formatHostPath(site.url)}
                  </a>
                  <button
                    type="button"
                    className="tag-remove-btn"
                    aria-label={`Remove website ${site.url}`}
                    onClick={() => handleDeleteWebsite(site.id, site.url)}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          ) : (
            <p className="detail-sub">No websites added yet.</p>
          )}
        </article>

        <article className="grid-panel span-two">
          <h2>Linked HR contacts</h2>
          {linkedHrs.length > 0 ? (
            linkedHrs.map((hr) => (
              <div key={hr.id} className="hr-detail-item">
                <div>
                  <div className="caution-inline-row">
                    <button
                      type="button"
                      className="role-link-btn"
                      onClick={() => onNavigate(`/hrs/${hr.id}`)}
                    >
                      {hr.fullName}
                    </button>
                    {hr.cautiousApplicationCount > 0 ? (
                      <CautionBadge count={hr.cautiousApplicationCount} />
                    ) : null}
                  </div>
                  <div className="role-sub">
                    {(() => {
                      const emails = getHrEmails(hr);
                      const phones = getHrPhones(hr);
                      return [
                        hr.roleTitle || 'HR Contact',
                        emails.length > 0 ? emails.join(', ') : 'No email',
                        ...phones,
                        ...(hr.companyId && hr.companyId !== companyId && hr.companyName
                          ? [`Primary: ${hr.companyName}`]
                          : [])
                      ].join(' • ');
                    })()}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-link"
                  aria-label={`View details for ${hr.fullName}`}
                  onClick={() => onNavigate(`/hrs/${hr.id}`)}
                >
                  View details <span aria-hidden="true">›</span>
                </button>
              </div>
            ))
          ) : (
            <p className="detail-sub">No HR contacts assigned to this company yet.</p>
          )}
        </article>
      </div>

      <WebsiteModal
        open={addWebsiteOpen}
        companyId={company.id}
        companyName={company.name}
        onClose={() => setAddWebsiteOpen(false)}
        onAdded={async () => {
          await loadCompany();
          await onRefreshShared();
        }}
        onNotify={onNotify}
      />

      <ConfirmDialog
        open={confirmSaveOpen}
        title="Confirm company update?"
        description={
          <>
            Save updated details for company <strong>{editName.trim()}</strong>?
          </>
        }
        confirmLabel="Update company"
        busyLabel="Updating..."
        busy={saving}
        onCancel={() => setConfirmSaveOpen(false)}
        onConfirm={handleConfirmUpdate}
      />

      <ConfirmDialog
        open={archiveOpen}
        title="Archive company?"
        description={
          <>
            Move <strong>{company.name}</strong> to the Archive section? Existing application logs
            and HR records keep their reference intact.
          </>
        }
        confirmLabel="Archive company"
        busyLabel="Archiving..."
        busy={updatingArchive}
        onCancel={() => setArchiveOpen(false)}
        onConfirm={() => handleSetArchived(true)}
      />
    </section>
  );
}
