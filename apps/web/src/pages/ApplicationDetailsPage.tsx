import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  addJobApplicationNote,
  fetchJobApplicationDetail,
  setJobApplicationArchived,
  setJobApplicationCaution,
  updateJobApplication,
  updateJobApplicationStatus
} from '../api/jobsApi.js';
import { CautionBadge } from '../components/common/CautionBadge.js';
import { ConfirmDialog } from '../components/common/ConfirmDialog.js';
import { HrMultiSelect } from '../components/common/HrMultiSelect.js';
import { LocationPicker } from '../components/common/LocationPicker.js';
import { ModalDialog } from '../components/common/ModalDialog.js';
import { StatusBadge } from '../components/common/StatusBadge.js';
import { CautionModal } from '../components/modals/CautionModal.js';
import { HrModal } from '../components/modals/HrModal.js';
import { WebsiteModal } from '../components/modals/WebsiteModal.js';
import {
  APPLICATION_STATUSES,
  WORK_MODES,
  type ApplicationStatus,
  type HrContactDto,
  type JobApplicationDetailDto,
  type ResumeDto
} from '../types/index.js';
import { attachFormValidationAccessibility } from '../utils/formAccessibility.js';
import { getHrEmails, getHrPhones } from '../utils/hrContacts.js';

interface ApplicationDetailsPageProps {
  jobId: string;
  allHrs: HrContactDto[];
  allResumes: ResumeDto[];
  onNavigate: (path: string) => void;
  onRefreshShared: () => Promise<void>;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

function formatDateTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return iso;
  }
  return parsed.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function ApplicationDetailsPage({
  jobId,
  allHrs,
  allResumes,
  onNavigate,
  onRefreshShared,
  onNotify
}: ApplicationDetailsPageProps) {
  const [detail, setDetail] = useState<JobApplicationDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusDraft, setStatusDraft] = useState<ApplicationStatus>('APPLIED');
  const [savingStatus, setSavingStatus] = useState(false);

  const [editingRole, setEditingRole] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [editAppliedAt, setEditAppliedAt] = useState('');
  const [editWorkMode, setEditWorkMode] = useState('');
  const [editSalary, setEditSalary] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editWebsiteId, setEditWebsiteId] = useState('');
  const [editResumeId, setEditResumeId] = useState('');
  const [addingNote, setAddingNote] = useState(false);
  const [newNoteDraft, setNewNoteDraft] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const editFormRef = useRef<HTMLFormElement | null>(null);

  const [attachHrOpen, setAttachHrOpen] = useState(false);
  const [selectedAttachIds, setSelectedAttachIds] = useState<Set<string>>(new Set());
  const [createHrOpen, setCreateHrOpen] = useState(false);
  const [addWebsiteOpen, setAddWebsiteOpen] = useState(false);
  const [cautionModalOpen, setCautionModalOpen] = useState(false);
  const [removeCautionOpen, setRemoveCautionOpen] = useState(false);
  const [updatingCaution, setUpdatingCaution] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [updatingArchive, setUpdatingArchive] = useState(false);

  const selectedEditResume = allResumes.find((res) => res.id === editResumeId) ?? null;

  const syncEditFormFromDetail = useCallback((data: JobApplicationDetailDto) => {
    setStatusDraft(data.status);
    setEditTitle(data.jobTitle);
    setEditUrl(data.jobUrl ?? '');
    setEditAppliedAt(data.appliedAt);
    setEditWorkMode(data.workMode ?? '');
    setEditSalary(data.salaryRange ?? '');
    setEditLocation(data.location ?? '');
    setEditWebsiteId(data.selectedWebsite?.id ?? '');
    setEditResumeId(data.resume?.id ?? '');
  }, []);

  const loadDetail = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const data = await fetchJobApplicationDetail(jobId, signal);
      setDetail(data);
      syncEditFormFromDetail(data);
    } catch (error) {
      if (!signal?.aborted) {
        setErrorMessage(
          error instanceof Error ? error.message : 'Unable to load job application details.'
        );
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, [jobId, syncEditFormFromDetail]);

  useEffect(() => {
    const controller = new AbortController();
    void loadDetail(controller.signal);
    return () => controller.abort();
  }, [loadDetail]);

  useEffect(() => {
    if (!editingRole || !editFormRef.current) {
      return;
    }
    return attachFormValidationAccessibility(editFormRef.current);
  }, [editingRole]);

  const handleStatusSave = async () => {
    if (!detail) {
      return;
    }
    setSavingStatus(true);
    try {
      const updated = await updateJobApplicationStatus(detail.id, statusDraft);
      setDetail(updated);
      syncEditFormFromDetail(updated);
      onNotify(`Status updated to ${updated.status}.`);
    } catch (error) {
      onNotify(
        error instanceof Error ? error.message : 'Unable to update application status.',
        'error'
      );
    } finally {
      setSavingStatus(false);
    }
  };

  const handleRoleUpdateSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!detail) {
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

  const handleConfirmRoleUpdate = async () => {
    if (!detail) {
      return;
    }
    setSavingEdit(true);
    setEditError(null);
    try {
      const updated = await updateJobApplication(detail.id, {
        jobTitle: editTitle.trim(),
        jobUrl: editUrl.trim() || null,
        appliedAt: editAppliedAt,
        workMode: editWorkMode || null,
        salaryRange: editSalary.trim() || null,
        location: editLocation.trim() || null,
        websiteId: editWebsiteId || null,
        resumeId: editResumeId || null
      });
      setDetail(updated);
      syncEditFormFromDetail(updated);
      setConfirmSaveOpen(false);
      setEditingRole(false);
      onNotify('Application details updated.');
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to update application details.';
      setConfirmSaveOpen(false);
      setEditError(message);
      onNotify(message, 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const openAttachHrModal = () => {
    if (!detail) {
      return;
    }
    setSelectedAttachIds(new Set(detail.hrContacts.map((hr) => hr.id)));
    setAttachHrOpen(true);
  };

  const handleSaveHrSelection = async (nextIds: string[]) => {
    if (!detail) {
      return;
    }
    try {
      const updated = await updateJobApplication(detail.id, { hrContactIds: nextIds });
      setDetail(updated);
      await onRefreshShared();
      setAttachHrOpen(false);
      onNotify('Updated HR contacts for this application.');
    } catch (error) {
      onNotify(
        error instanceof Error ? error.message : 'Unable to update HR contacts.',
        'error'
      );
    }
  };

  const handleRemoveHr = async (hrId: string) => {
    if (!detail) {
      return;
    }
    const remainingIds = detail.hrContacts
      .filter((hr) => hr.id !== hrId)
      .map((hr) => hr.id);
    await handleSaveHrSelection(remainingIds);
  };

  const handleAddNote = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!detail) {
      return;
    }
    const trimmed = newNoteDraft.trim();
    if (trimmed.length === 0) {
      onNotify('Please enter a note before adding.', 'error');
      return;
    }
    setSavingNote(true);
    try {
      const updated = await addJobApplicationNote(detail.id, trimmed);
      setDetail(updated);
      syncEditFormFromDetail(updated);
      setNewNoteDraft('');
      setAddingNote(false);
      onNotify('Note added to application.');
    } catch (error) {
      onNotify(
        error instanceof Error ? error.message : 'Unable to add note.',
        'error'
      );
    } finally {
      setSavingNote(false);
    }
  };

  const handleClearCaution = async () => {
    if (!detail) {
      return;
    }
    setUpdatingCaution(true);
    try {
      const updated = await setJobApplicationCaution(detail.id, { cautious: false });
      setDetail(updated);
      syncEditFormFromDetail(updated);
      setRemoveCautionOpen(false);
      await onRefreshShared();
      onNotify(`Removed caution flag from ${detail.jobTitle}.`);
    } catch (error) {
      onNotify(
        error instanceof Error ? error.message : 'Unable to remove caution flag.',
        'error'
      );
    } finally {
      setUpdatingCaution(false);
    }
  };

  const handleSetArchived = async (archived: boolean) => {
    if (!detail) {
      return;
    }
    setUpdatingArchive(true);
    try {
      const updated = await setJobApplicationArchived(detail.id, archived);
      setDetail(updated);
      syncEditFormFromDetail(updated);
      setArchiveOpen(false);
      onNotify(
        archived
          ? `Archived application for ${detail.jobTitle}.`
          : `Restored ${detail.jobTitle} to applications.`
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
        <p className="loading-state">Loading application details...</p>
      </section>
    );
  }

  if (errorMessage || !detail) {
    return (
      <section className="stripe-container narrow-container">
        <div className="breadcrumb-row">
          <a
            href="/"
            className="accent-link"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/');
            }}
          >
            ‹ Back to applications
          </a>
        </div>
        <div className="alert-error" role="alert">
          {errorMessage ?? 'Job application not found.'}
        </div>
      </section>
    );
  }

  const companyHref = detail.selectedWebsite?.url ?? detail.company.websites[0]?.url ?? null;
  const otherCautiousCount = detail.cautionedAt
    ? Math.max(0, detail.company.cautiousApplicationCount - 1)
    : detail.company.cautiousApplicationCount;

  return (
    <section className="stripe-container narrow-container">
      <div className="breadcrumb-row">
        <a
          href={detail.isDraft ? '/drafts' : detail.archivedAt ? '/archive' : '/'}
          className="accent-link"
          onClick={(e) => {
            e.preventDefault();
            onNavigate(detail.isDraft ? '/drafts' : detail.archivedAt ? '/archive' : '/');
          }}
        >
          {detail.isDraft
            ? '‹ Back to drafts'
            : detail.archivedAt
              ? '‹ Back to archive'
              : '‹ Back to applications'}
        </a>
        <div className="action-cell-group">
          {!detail.isDraft && !detail.cautionedAt ? (
            <button
              type="button"
              className="btn btn-caution btn-sm"
              onClick={() => setCautionModalOpen(true)}
            >
              Mark as cautious
            </button>
          ) : null}
          {detail.archivedAt ? (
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
              Archive application
            </button>
          )}
        </div>
      </div>

      {detail.isDraft ? (
        <div className="draft-banner" role="status">
          <span>
            <strong>Draft application:</strong> Attach a resume and promote this role from the
            Drafts section before tracking status or caution flags.
          </span>
          <button
            type="button"
            className="btn btn-stripe btn-sm"
            onClick={() => onNavigate(`/drafts/${detail.id}`)}
          >
            Open in Drafts ›
          </button>
        </div>
      ) : null}

      <div className="detail-hero">
        <div>
          <div className="caution-inline-row">
            <h1>{detail.jobTitle}</h1>
            {detail.isDraft ? <span className="draft-badge">Draft</span> : null}
            {detail.cautionedAt ? <CautionBadge /> : null}
          </div>
          <p className="detail-sub">
            {detail.company.name} • {detail.isDraft ? 'Draft date' : 'Applied'} {detail.appliedAt}
            {detail.archivedAt ? ` • Archived ${detail.archivedAt.slice(0, 10)}` : ''}
          </p>
        </div>
        {!detail.isDraft ? (
          <div className="status-editor">
            <label htmlFor="detail-status-select" className="visually-hidden">
              Application Status
            </label>
            <select
              id="detail-status-select"
              className="stripe-select"
              value={statusDraft}
              onChange={(e) => setStatusDraft(e.target.value as ApplicationStatus)}
            >
              {APPLICATION_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status.replaceAll('_', ' ')}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-stripe"
              disabled={savingStatus}
              onClick={handleStatusSave}
            >
              {savingStatus ? 'Updating...' : 'Update status ›'}
            </button>
          </div>
        ) : null}
      </div>

      {detail.cautionedAt ? (
        <div className="caution-banner" role="status" aria-live="polite">
          <div className="caution-banner-head-row">
            <div className="caution-banner-head">
              <span className="caution-banner-title">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
                  <line x1="12" y1="9" x2="12" y2="13" />
                  <line x1="12" y1="17" x2="12.01" y2="17" />
                </svg>
                <span>Marked as cautious</span>
              </span>
              <span className="caution-banner-meta">
                Flagged on {formatDateTime(detail.cautionedAt)} • Future applications to{' '}
                {detail.company.name} or with linked HR contacts will show this warning.
              </span>
            </div>
            <div className="action-cell-group">
              <button
                type="button"
                className="btn btn-caution btn-sm"
                onClick={() => setCautionModalOpen(true)}
              >
                Edit reason
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setRemoveCautionOpen(true)}
              >
                Remove caution
              </button>
            </div>
          </div>
          <p className="caution-reason-text">
            {detail.cautionReason ?? 'No reason recorded.'}
          </p>
        </div>
      ) : null}

      <div className="stripe-grid-cards">
        <article className="grid-panel">
          <div className="panel-head-row">
            <h2>Role overview</h2>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => {
                if (editingRole) {
                  syncEditFormFromDetail(detail);
                  setEditError(null);
                  setEditingRole(false);
                } else {
                  setEditError(null);
                  setEditingRole(true);
                }
              }}
            >
              {editingRole ? 'Cancel edit' : 'Edit details'}
            </button>
          </div>

          {!editingRole ? (
            <dl className="detail-dl">
              <dt>Status</dt>
              <dd>
                <StatusBadge status={detail.status} />
              </dd>
              <dt>Work Mode</dt>
              <dd>{detail.workMode || '—'}</dd>
              <dt>Salary Range</dt>
              <dd>{detail.salaryRange || '—'}</dd>
              <dt>Location</dt>
              <dd>{detail.location || '—'}</dd>
              <dt>Job URL</dt>
              <dd>
                {detail.jobUrl ? (
                  <a
                    className="stripe-link"
                    href={detail.jobUrl}
                    target="_blank"
                    rel="noreferrer"
                    title={detail.jobUrl}
                  >
                    Job Link ↗
                  </a>
                ) : (
                  '—'
                )}
              </dd>
            </dl>
          ) : (
            <form
              ref={editFormRef}
              className="dialog-form"
              onSubmit={handleRoleUpdateSubmit}
              noValidate
            >
              <p className="field-hint">Fields marked * are required.</p>
              {editError ? (
                <div className="alert-error" role="alert">
                  {editError}
                </div>
              ) : null}
              <div className="field">
                <label htmlFor="edit-job-title">
                  Job Title <span aria-hidden="true">*</span>
                </label>
                <input
                  id="edit-job-title"
                  name="jobTitle"
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  data-error="edit-job-title-error"
                />
                <span id="edit-job-title-error" className="error-msg">
                  Error: Job title is required.
                </span>
              </div>
              <div className="field">
                <label htmlFor="edit-job-url">Job URL</label>
                <input
                  id="edit-job-url"
                  name="jobUrl"
                  type="url"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={editUrl}
                  onChange={(e) => setEditUrl(e.target.value)}
                  data-error="edit-job-url-error"
                />
                <span id="edit-job-url-error" className="error-msg">
                  Error: Enter a valid URL starting with http:// or https://.
                </span>
              </div>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="edit-job-applied">Applied Date</label>
                  <input
                    id="edit-job-applied"
                    name="appliedAt"
                    type="date"
                    value={editAppliedAt}
                    onChange={(e) => setEditAppliedAt(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="edit-job-mode">Work Mode</label>
                  <select
                    id="edit-job-mode"
                    name="workMode"
                    value={editWorkMode}
                    onChange={(e) => setEditWorkMode(e.target.value)}
                  >
                    <option value="">Unspecified</option>
                    {WORK_MODES.map((mode) => (
                      <option key={mode} value={mode}>
                        {mode}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="edit-job-salary">Salary Range</label>
                  <input
                    id="edit-job-salary"
                    name="salaryRange"
                    type="text"
                    value={editSalary}
                    onChange={(e) => setEditSalary(e.target.value)}
                  />
                </div>
                <div className="span-two">
                  <LocationPicker
                    idPrefix="edit-job-location"
                    legend="Location"
                    value={editLocation}
                    onChange={setEditLocation}
                  />
                </div>
                <div className="field span-two">
                  <label htmlFor="edit-job-website">Company Website</label>
                  <select
                    id="edit-job-website"
                    name="websiteId"
                    value={editWebsiteId}
                    onChange={(e) => setEditWebsiteId(e.target.value)}
                  >
                    <option value="">None selected</option>
                    {detail.company.websites.map((site) => (
                      <option key={site.id} value={site.id}>
                        {site.label}: {site.url}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field span-two">
                  <label htmlFor="edit-job-resume">Resume</label>
                  <select
                    id="edit-job-resume"
                    name="resumeId"
                    title={
                      selectedEditResume
                        ? `${selectedEditResume.title} (v${selectedEditResume.version} • ${selectedEditResume.fileName})`
                        : 'No resume attached'
                    }
                    value={editResumeId}
                    onChange={(e) => setEditResumeId(e.target.value)}
                  >
                    <option value="">No resume attached</option>
                    {allResumes.map((res) => (
                      <option key={res.id} value={res.id}>
                        {res.title} (v{res.version} • {res.fileName})
                      </option>
                    ))}
                  </select>
                  {selectedEditResume ? (
                    <span className="field-hint">
                      Selected: {selectedEditResume.title} (v{selectedEditResume.version} •{' '}
                      {selectedEditResume.fileName})
                    </span>
                  ) : null}
                </div>
              </div>
              <div className="inline-actions">
                <button type="submit" className="btn btn-stripe btn-sm" disabled={savingEdit}>
                  {savingEdit ? 'Saving...' : 'Save changes'}
                </button>
              </div>
            </form>
          )}
        </article>

        <article className="grid-panel">
          <div className="panel-head-row">
            <h2>Company &amp; websites</h2>
            <div className="action-cell-group">
              <button
                type="button"
                className="btn-link"
                onClick={() => onNavigate(`/companies/${detail.company.id}`)}
              >
                View company <span aria-hidden="true">›</span>
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setAddWebsiteOpen(true)}
              >
                + Add website
              </button>
            </div>
          </div>
          <dl className="detail-dl">
            <dt>Company</dt>
            <dd>
              <div className="caution-inline-row">
                <span>{detail.company.name}</span>
                {detail.company.cautiousApplicationCount > 0 ? (
                  <CautionBadge count={detail.company.cautiousApplicationCount} />
                ) : null}
              </div>
              {otherCautiousCount > 0 ? (
                <div className="detail-caution-note">
                  {otherCautiousCount}{' '}
                  {otherCautiousCount === 1
                    ? 'other application at this company is'
                    : 'other applications at this company are'}{' '}
                  marked cautious.
                </div>
              ) : null}
            </dd>
            <dt>Industry</dt>
            <dd>{detail.company.industry || '—'}</dd>
            <dt>Location</dt>
            <dd>{detail.company.location || '—'}</dd>
            <dt>Company Website</dt>
            <dd>
              {companyHref ? (
                <a className="stripe-link" href={companyHref} target="_blank" rel="noreferrer">
                  {companyHref}
                </a>
              ) : (
                '—'
              )}
            </dd>
            <dt>All Websites</dt>
            <dd>
              {detail.company.websites.length > 0 ? (
                <div className="tag-list">
                  {detail.company.websites.map((site) => (
                    <a
                      key={site.id}
                      className="stripe-tag"
                      href={site.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {site.label}: {site.url.replace(/^https?:\/\//, '')}
                    </a>
                  ))}
                </div>
              ) : (
                '—'
              )}
            </dd>
          </dl>
        </article>

        <article className="grid-panel">
          <div className="panel-head-row">
            <h2>HR contacts</h2>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={openAttachHrModal}
            >
              + Attach HR
            </button>
          </div>
          {detail.hrContacts.length > 0 ? (
            detail.hrContacts.map((hr) => (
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
                  <span className="role-sub">{hr.roleTitle || 'HR Contact'}</span>
                  <div className="role-sub">
                    {(() => {
                      const emails = getHrEmails(hr);
                      const phones = getHrPhones(hr);
                      const parts = [
                        emails.length > 0 ? emails.join(', ') : 'No email',
                        ...phones
                      ];
                      return parts.join(' • ');
                    })()}
                  </div>
                  {hr.linkedinUrl ? (
                    <a
                      className="stripe-link"
                      href={hr.linkedinUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      LinkedIn Profile ↗
                    </a>
                  ) : null}
                </div>
                <button
                  type="button"
                  className="btn-link btn-link-danger"
                  aria-label={`Remove ${hr.fullName}`}
                  onClick={() => handleRemoveHr(hr.id)}
                >
                  Remove
                </button>
              </div>
            ))
          ) : (
            <p className="detail-sub">No HR contacts linked yet.</p>
          )}
        </article>

        <article className="grid-panel">
          <h2>Resume (Google Drive)</h2>
          {detail.resume ? (
            <dl className="detail-dl">
              <dt>Title</dt>
              <dd>{detail.resume.title}</dd>
              <dt>Version</dt>
              <dd>
                <span className="version-tag">v{detail.resume.version}</span>
              </dd>
              <dt>File</dt>
              <dd>
                {detail.resume.fileName} (
                {detail.resume.fileSizeBytes > 0
                  ? `${Math.max(1, Math.round(detail.resume.fileSizeBytes / 1024))} KB`
                  : 'Drive link'}
                )
              </dd>
              <dt>Drive Link</dt>
              <dd>
                <a
                  className="btn btn-outline btn-sm"
                  href={detail.resume.driveUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open in Google Drive ›
                </a>
              </dd>
            </dl>
          ) : (
            <p className="detail-sub">No resume linked.</p>
          )}
        </article>

        <article className="grid-panel span-two">
          <div className="panel-head-row">
            <h2>Notes</h2>
            {!addingNote ? (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setNewNoteDraft('');
                  setAddingNote(true);
                }}
              >
                + Add note
              </button>
            ) : null}
          </div>
          {addingNote ? (
            <form className="dialog-form job-note-form" onSubmit={handleAddNote}>
              <div className="field">
                <label htmlFor="new-job-note" className="visually-hidden">
                  New note
                </label>
                <textarea
                  id="new-job-note"
                  name="content"
                  rows={3}
                  maxLength={5000}
                  placeholder="Add an update, interview feedback, or hold reason..."
                  value={newNoteDraft}
                  onChange={(e) => setNewNoteDraft(e.target.value)}
                />
              </div>
              <div className="inline-actions">
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={savingNote}
                  onClick={() => {
                    setNewNoteDraft('');
                    setAddingNote(false);
                  }}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-stripe btn-sm" disabled={savingNote}>
                  {savingNote ? 'Adding...' : 'Add note'}
                </button>
              </div>
            </form>
          ) : null}
          {detail.noteEntries && detail.noteEntries.length > 0 ? (
            <ol className="timeline job-notes-list">
              {detail.noteEntries.map((entry) => (
                <li key={entry.id} className="job-note-item">
                  <span className="job-note-date">{formatDateTime(entry.createdAt)}</span>
                  <p className="job-notes-text">{entry.content}</p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="detail-sub">No notes added yet.</p>
          )}
        </article>

        <article className="grid-panel span-two">
          <h2>Status history</h2>
          <ol className="timeline">
            {detail.statusHistory.map((entry) => (
              <li key={entry.id}>
                <StatusBadge status={entry.toStatus} />
                <span className="role-sub">
                  {entry.fromStatus ? `from ${entry.fromStatus}` : 'initial'} •{' '}
                  {formatDateTime(entry.changedAt)}
                </span>
              </li>
            ))}
          </ol>
        </article>
      </div>

      <ModalDialog
        open={attachHrOpen}
        title="Attach HR contacts"
        onClose={() => setAttachHrOpen(false)}
      >
        <div className="dialog-form">
          <div className="panel-head-row">
            <span className="detail-sub">Select one or more HR contacts for this job.</span>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => {
                setAttachHrOpen(false);
                setCreateHrOpen(true);
              }}
            >
              + Create new HR
            </button>
          </div>
          <HrMultiSelect
            id="detail-hr-select"
            label="Saved HR Contacts"
            hrs={allHrs}
            selectedIds={selectedAttachIds}
            prioritizeCompanyId={detail.company.id}
            inlinePanel
            onChange={setSelectedAttachIds}
          />
          <div className="dialog-actions">
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setAttachHrOpen(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-stripe"
              onClick={() => handleSaveHrSelection(Array.from(selectedAttachIds))}
            >
              Save HR contacts
            </button>
          </div>
        </div>
      </ModalDialog>

      <HrModal
        open={createHrOpen}
        companies={[
          {
            id: detail.company.id,
            name: detail.company.name,
            industry: detail.company.industry,
            location: detail.company.location,
            notes: detail.company.notes,
            websites: detail.company.websites,
            hrCount: 0,
            applicationCount: 0,
            cautiousApplicationCount: detail.company.cautiousApplicationCount,
            archivedAt: null,
            createdAt: '',
            updatedAt: ''
          }
        ]}
        defaultCompanyId={detail.company.id}
        onClose={() => setCreateHrOpen(false)}
        onCreated={async (createdHr) => {
          const nextIds = Array.from(
            new Set([...detail.hrContacts.map((h) => h.id), createdHr.id])
          );
          await handleSaveHrSelection(nextIds);
        }}
        onNotify={onNotify}
      />

      <WebsiteModal
        open={addWebsiteOpen}
        companyId={detail.company.id}
        companyName={detail.company.name}
        onClose={() => setAddWebsiteOpen(false)}
        onAdded={async () => {
          await loadDetail();
          await onRefreshShared();
        }}
        onNotify={onNotify}
      />

      <ConfirmDialog
        open={confirmSaveOpen}
        title="Confirm application update?"
        description={
          <>
            Save updated details for <strong>{editTitle.trim()}</strong> at{' '}
            <strong>{detail.company.name}</strong>?
          </>
        }
        confirmLabel="Update application"
        busyLabel="Updating..."
        busy={savingEdit}
        onCancel={() => setConfirmSaveOpen(false)}
        onConfirm={handleConfirmRoleUpdate}
      />

      <CautionModal
        open={cautionModalOpen}
        jobId={detail.id}
        jobTitle={detail.jobTitle}
        companyName={detail.company.name}
        isCurrentlyCautious={detail.cautionedAt !== null}
        initialReason={detail.cautionReason}
        onClose={() => setCautionModalOpen(false)}
        onUpdated={async (updated) => {
          setDetail(updated);
          syncEditFormFromDetail(updated);
          await onRefreshShared();
        }}
        onNotify={onNotify}
      />

      <ConfirmDialog
        open={removeCautionOpen}
        title="Remove caution flag?"
        description={
          <>
            Remove the cautious flag and recorded reason from <strong>{detail.jobTitle}</strong>{' '}
            at <strong>{detail.company.name}</strong>?
          </>
        }
        confirmLabel="Remove caution"
        busyLabel="Removing..."
        busy={updatingCaution}
        onCancel={() => setRemoveCautionOpen(false)}
        onConfirm={handleClearCaution}
      />

      <ConfirmDialog
        open={archiveOpen}
        title="Archive job application?"
        description={
          <>
            Move <strong>{detail.jobTitle}</strong> at <strong>{detail.company.name}</strong> to
            the Archive section? Company records, HR contacts, and Drive resumes will be kept.
          </>
        }
        confirmLabel="Archive application"
        busyLabel="Archiving..."
        busy={updatingArchive}
        onCancel={() => setArchiveOpen(false)}
        onConfirm={() => handleSetArchived(true)}
      />
    </section>
  );
}
