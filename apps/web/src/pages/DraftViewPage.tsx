import { useCallback, useEffect, useState } from 'react';
import {
  fetchCautiousMatches,
  fetchJobApplicationDetail,
  setJobApplicationArchived
} from '../api/jobsApi.js';
import { CautionBadge } from '../components/common/CautionBadge.js';
import { CautionMatchesBanner } from '../components/common/CautionMatchesBanner.js';
import { ConfirmDialog } from '../components/common/ConfirmDialog.js';
import { StatusBadge } from '../components/common/StatusBadge.js';
import { DraftPromoteModal } from '../components/modals/DraftPromoteModal.js';
import type { CautiousApplicationMatchDto, JobApplicationDetailDto } from '../types/index.js';
import { getHrEmails, getHrPhones } from '../utils/hrContacts.js';

interface DraftViewPageProps {
  jobId: string;
  onNavigate: (path: string) => void;
  onRefreshAll: () => Promise<void>;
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

export function DraftViewPage({
  jobId,
  onNavigate,
  onRefreshAll,
  onNotify
}: DraftViewPageProps) {
  const [detail, setDetail] = useState<JobApplicationDetailDto | null>(null);
  const [cautiousMatches, setCautiousMatches] = useState<CautiousApplicationMatchDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [updatingArchive, setUpdatingArchive] = useState(false);
  const [promoteOpen, setPromoteOpen] = useState(false);

  const loadDetail = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setLoadError(null);
      try {
        const data = await fetchJobApplicationDetail(jobId, signal);
        setDetail(data);
        const hrIds = data.hrContacts
          .filter((hr) => hr.cautiousApplicationCount > 0)
          .map((hr) => hr.id);
        if (data.isDraft && (data.company.cautiousApplicationCount > 0 || hrIds.length > 0)) {
          try {
            const matches = await fetchCautiousMatches(
              {
                companyId: data.company.id,
                ...(hrIds.length > 0 ? { hrIds } : {})
              },
              signal
            );
            setCautiousMatches(matches);
          } catch {
            if (!signal?.aborted) {
              setCautiousMatches([]);
            }
          }
        } else {
          setCautiousMatches([]);
        }
      } catch (error) {
        if (!signal?.aborted) {
          setLoadError(
            error instanceof Error ? error.message : 'Unable to load draft application.'
          );
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [jobId]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadDetail(controller.signal);
    return () => controller.abort();
  }, [loadDetail]);

  const handleSetArchived = async (archived: boolean) => {
    if (!detail) {
      return;
    }
    setUpdatingArchive(true);
    try {
      const updated = await setJobApplicationArchived(detail.id, archived);
      setDetail(updated);
      setArchiveOpen(false);
      onNotify(archived ? 'Draft archived.' : 'Draft restored.');
    } catch (error) {
      onNotify(
        error instanceof Error ? error.message : 'Unable to update draft archive state.',
        'error'
      );
    } finally {
      setUpdatingArchive(false);
    }
  };

  if (loading) {
    return (
      <section className="stripe-container narrow-container">
        <p className="loading-state">Loading draft details...</p>
      </section>
    );
  }

  if (loadError || !detail) {
    return (
      <section className="stripe-container narrow-container">
        <div className="breadcrumb-row">
          <a
            href="/drafts"
            className="accent-link"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/drafts');
            }}
          >
            ‹ Back to drafts
          </a>
        </div>
        <div className="alert-error" role="alert">
          {loadError || 'Draft application not found.'}
        </div>
      </section>
    );
  }

  if (detail.isDraft !== true) {
    return (
      <section className="stripe-container narrow-container">
        <div className="draft-banner" role="status">
          <span>
            <strong>Already in Applications:</strong> This record has already been moved out of
            drafts.
          </span>
          <button
            type="button"
            className="btn btn-stripe btn-sm"
            onClick={() => onNavigate(`/jobs/${detail.id}`)}
          >
            View application ›
          </button>
        </div>
      </section>
    );
  }

  const canPromote = detail.resume !== null && detail.archivedAt === null;
  const source = detail.source === 'muse' ? 'muse' : 'web';
  const companyHref = detail.selectedWebsite?.url ?? detail.company.websites[0]?.url ?? null;

  return (
    <section className="stripe-container narrow-container">
      <div className="breadcrumb-row">
        <a
          href="/drafts"
          className="accent-link"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/drafts');
          }}
        >
          ‹ Back to drafts
        </a>
        <div className="action-cell-group">
          {detail.archivedAt === null ? (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => onNavigate(`/drafts/${detail.id}/edit`)}
            >
              Edit draft
            </button>
          ) : null}
          {detail.archivedAt ? (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={updatingArchive}
              onClick={() => void handleSetArchived(false)}
            >
              {updatingArchive ? 'Restoring...' : 'Restore draft'}
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setArchiveOpen(true)}
            >
              Archive draft
            </button>
          )}
        </div>
      </div>

      <div className="detail-hero">
        <div>
          <div className="caution-inline-row">
            <h1>{detail.jobTitle}</h1>
            <span className="draft-badge">Draft</span>
            <span className={`source-tag source-tag-${source}`}>
              {source === 'muse' ? 'Muse' : 'Web'}
            </span>
          </div>
          <p className="detail-sub">
            {detail.company.name} • Updated {detail.updatedAt.slice(0, 10)}
            {detail.externalRef ? ` • Ref ${detail.externalRef}` : ''}
            {detail.archivedAt ? ` • Archived ${detail.archivedAt.slice(0, 10)}` : ''}
          </p>
        </div>
      </div>

      <div className="draft-promote-bar">
        <div>
          {detail.resume ? (
            <span className="resume-ready-tag">
              Resume attached: {detail.resume.title} (v{detail.resume.version})
            </span>
          ) : (
            <span className="resume-missing-tag">Resume missing — required to move</span>
          )}
          <p className="draft-promote-hint">
            {detail.archivedAt
              ? 'Restore this archived draft before editing or moving it to Applications.'
              : detail.resume
                ? 'Review the details below before moving this draft to Applications.'
                : 'Attach a Drive resume before moving this draft to Applications.'}
          </p>
        </div>
        <div className="action-cell-group">
          {!detail.resume && detail.archivedAt === null ? (
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => onNavigate(`/drafts/${detail.id}/edit?focus=resume`)}
            >
              Attach resume
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn-stripe"
            disabled={!canPromote}
            onClick={() => setPromoteOpen(true)}
          >
            Move to Applications ›
          </button>
        </div>
      </div>

      <CautionMatchesBanner
        heading={
          cautiousMatches.length === 1
            ? 'Caution: A linked company or HR contact has a flagged application'
            : `Caution: Linked company or HR contacts have ${cautiousMatches.length} flagged applications`
        }
        description="Review these earlier experiences before moving this draft to Applications."
        matches={cautiousMatches}
        openInNewTab
      />

      <div className="stripe-grid-cards">
        <article className="grid-panel">
          <h2>Role overview</h2>
          <dl className="detail-dl">
            <dt>Intended Status</dt>
            <dd>
              <StatusBadge status={detail.status} />
            </dd>
            <dt>Draft Date</dt>
            <dd className="tabular-cell">{detail.appliedAt}</dd>
            <dt>Work Mode</dt>
            <dd>{detail.workMode || '—'}</dd>
            <dt>Salary Range</dt>
            <dd>{detail.salaryRange || '—'}</dd>
            <dt>Job Location</dt>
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
            <dt>External Ref</dt>
            <dd>{detail.externalRef || '—'}</dd>
          </dl>
        </article>

        <article className="grid-panel">
          <div className="panel-head-row">
            <h2>Company &amp; websites</h2>
            <button
              type="button"
              className="btn-link"
              onClick={() => onNavigate(`/companies/${detail.company.id}`)}
            >
              View company <span aria-hidden="true">›</span>
            </button>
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
              {detail.company.cautiousApplicationCount > 0 ? (
                <div className="detail-caution-note">
                  {detail.company.cautiousApplicationCount}{' '}
                  {detail.company.cautiousApplicationCount === 1
                    ? 'application at this company is'
                    : 'applications at this company are'}{' '}
                  marked cautious.
                </div>
              ) : null}
            </dd>
            <dt>Industry</dt>
            <dd>{detail.company.industry || '—'}</dd>
            <dt>HQ Location</dt>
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
            {detail.company.notes ? (
              <>
                <dt>Notes</dt>
                <dd>
                  <span className="job-notes-text">{detail.company.notes}</span>
                </dd>
              </>
            ) : null}
          </dl>
        </article>

        <article className="grid-panel">
          <h2>HR contacts</h2>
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
                  {hr.notes ? <span className="role-sub">{hr.notes}</span> : null}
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
            <div>
              <span className="resume-missing-tag">Missing — required</span>
              <p className="detail-sub">
                Attach a Google Drive resume before moving this draft to Applications.
              </p>
            </div>
          )}
        </article>

        <article className="grid-panel span-two">
          <h2>Notes</h2>
          {detail.notes ? <p className="job-notes-text">{detail.notes}</p> : null}
          {detail.noteEntries && detail.noteEntries.length > 0 ? (
            <ol className="timeline job-notes-list">
              {detail.noteEntries.map((entry) => (
                <li key={entry.id} className="job-note-item">
                  <span className="job-note-date">{formatDateTime(entry.createdAt)}</span>
                  <p className="job-notes-text">{entry.content}</p>
                </li>
              ))}
            </ol>
          ) : null}
          {!detail.notes && (!detail.noteEntries || detail.noteEntries.length === 0) ? (
            <p className="detail-sub">No notes added yet.</p>
          ) : null}
        </article>
      </div>

      <DraftPromoteModal
        open={promoteOpen}
        detail={detail}
        onClose={() => setPromoteOpen(false)}
        onPromoted={async (promoted) => {
          await onRefreshAll();
          setPromoteOpen(false);
          onNotify(`Moved ${promoted.jobTitle} to Applications.`);
          onNavigate(`/jobs/${promoted.id}`);
        }}
      />

      <ConfirmDialog
        open={archiveOpen}
        title="Archive draft application?"
        description={
          <>
            This removes <strong>{detail.jobTitle}</strong> from active drafts. You can restore
            it anytime from the Archived drafts filter.
          </>
        }
        confirmLabel="Archive draft"
        busyLabel="Archiving..."
        busy={updatingArchive}
        onCancel={() => setArchiveOpen(false)}
        onConfirm={() => void handleSetArchived(true)}
      />
    </section>
  );
}
