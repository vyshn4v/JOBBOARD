import { useEffect, useState } from 'react';
import { fetchCompanies, setCompanyArchived } from '../api/companiesApi.js';
import { fetchHrContacts, setHrContactArchived } from '../api/hrsApi.js';
import { fetchJobApplications, setJobApplicationArchived } from '../api/jobsApi.js';
import { fetchResumes, setResumeArchived } from '../api/resumesApi.js';
import { DataTable, type DataTableColumn } from '../components/common/DataTable.js';
import { StatusBadge } from '../components/common/StatusBadge.js';
import {
  APPLICATION_STATUSES,
  type CompanyDto,
  type HrContactDto,
  type JobApplicationListItemDto,
  type ResumeDto
} from '../types/index.js';

interface ArchivePageProps {
  companies: CompanyDto[];
  onNavigate: (path: string) => void;
  onRefreshShared: () => Promise<void>;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

const JOB_COLUMNS: DataTableColumn[] = [
  { key: 'role', label: 'Role' },
  { key: 'company', label: 'Company' },
  { key: 'companyWebsite', label: 'Company Website' },
  { key: 'jobUrl', label: 'Job URL' },
  { key: 'hrContacts', label: 'HR Contacts' },
  { key: 'resume', label: 'Resume' },
  { key: 'status', label: 'Status' },
  { key: 'applied', label: 'Applied' },
  { key: 'action', label: 'Action' }
];

const HR_COLUMNS: DataTableColumn[] = [
  { key: 'contact', label: 'Contact' },
  { key: 'role', label: 'Role' },
  { key: 'company', label: 'Company' },
  { key: 'email', label: 'Email' },
  { key: 'phone', label: 'Phone' },
  { key: 'linkedin', label: 'LinkedIn' },
  { key: 'archived', label: 'Archived' },
  { key: 'action', label: 'Action' }
];

const COMPANY_COLUMNS: DataTableColumn[] = [
  { key: 'company', label: 'Company' },
  { key: 'industry', label: 'Industry' },
  { key: 'location', label: 'Location' },
  { key: 'websites', label: 'Websites' },
  { key: 'hrs', label: 'HRs' },
  { key: 'archived', label: 'Archived' },
  { key: 'action', label: 'Action' }
];

const RESUME_COLUMNS: DataTableColumn[] = [
  { key: 'title', label: 'Resume' },
  { key: 'version', label: 'Version' },
  { key: 'fileName', label: 'File Name' },
  { key: 'size', label: 'Size' },
  { key: 'apps', label: 'Apps' },
  { key: 'archived', label: 'Archived' },
  { key: 'action', label: 'Action' }
];

function formatHostPath(url: string): string {
  return url.replace(/^https?:\/\//, '').replace(/\/$/, '');
}

export function ArchivePage({
  companies,
  onNavigate,
  onRefreshShared,
  onNotify
}: ArchivePageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [companyFilter, setCompanyFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<'recent' | 'company' | 'status'>('recent');
  const [archivedJobs, setArchivedJobs] = useState<JobApplicationListItemDto[]>([]);
  const [archivedCompanies, setArchivedCompanies] = useState<CompanyDto[]>([]);
  const [archivedHrs, setArchivedHrs] = useState<HrContactDto[]>([]);
  const [archivedResumes, setArchivedResumes] = useState<ResumeDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [restoringKey, setRestoringKey] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const [jobs, archivedCompanyRows, hrs, resumes] = await Promise.all([
          fetchJobApplications(
            {
              status: statusFilter,
              companyId: companyFilter,
              query: searchQuery,
              sort: sortBy,
              archived: true
            },
            controller.signal
          ),
          fetchCompanies(
            {
              archived: true,
              query: searchQuery
            },
            controller.signal
          ),
          fetchHrContacts(
            {
              archived: true,
              query: searchQuery,
              ...(companyFilter !== 'ALL' ? { companyId: companyFilter } : {})
            },
            controller.signal
          ),
          fetchResumes(
            {
              archived: true,
              query: searchQuery
            },
            controller.signal
          )
        ]);
        setArchivedJobs(jobs);
        setArchivedCompanies(
          companyFilter === 'ALL'
            ? archivedCompanyRows
            : archivedCompanyRows.filter((c) => c.id === companyFilter)
        );
        setArchivedHrs(hrs);
        setArchivedResumes(resumes);
      } catch (error) {
        if (!controller.signal.aborted) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Unable to load archived items.'
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 120);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, statusFilter, companyFilter, sortBy]);

  const handleResetFilters = () => {
    setSearchQuery('');
    setStatusFilter('ALL');
    setCompanyFilter('ALL');
    setSortBy('recent');
  };

  const handleRestoreJob = async (job: JobApplicationListItemDto) => {
    setRestoringKey(`job:${job.id}`);
    try {
      await setJobApplicationArchived(job.id, false);
      setArchivedJobs((prev) => prev.filter((item) => item.id !== job.id));
      onNotify(`Restored ${job.jobTitle} to applications.`);
    } catch (error) {
      onNotify(
        error instanceof Error ? error.message : 'Unable to restore application.',
        'error'
      );
    } finally {
      setRestoringKey(null);
    }
  };

  const handleRestoreHr = async (hr: HrContactDto) => {
    setRestoringKey(`hr:${hr.id}`);
    try {
      await setHrContactArchived(hr.id, false);
      setArchivedHrs((prev) => prev.filter((item) => item.id !== hr.id));
      await onRefreshShared();
      onNotify(`Restored ${hr.fullName} to HR contacts.`);
    } catch (error) {
      onNotify(
        error instanceof Error ? error.message : 'Unable to restore HR contact.',
        'error'
      );
    } finally {
      setRestoringKey(null);
    }
  };

  const handleRestoreCompany = async (company: CompanyDto) => {
    setRestoringKey(`company:${company.id}`);
    try {
      await setCompanyArchived(company.id, false);
      setArchivedCompanies((prev) => prev.filter((item) => item.id !== company.id));
      await onRefreshShared();
      onNotify(`Restored ${company.name} to companies.`);
    } catch (error) {
      onNotify(
        error instanceof Error ? error.message : 'Unable to restore company.',
        'error'
      );
    } finally {
      setRestoringKey(null);
    }
  };

  const handleRestoreResume = async (resume: ResumeDto) => {
    setRestoringKey(`resume:${resume.id}`);
    try {
      await setResumeArchived(resume.id, false);
      setArchivedResumes((prev) => prev.filter((item) => item.id !== resume.id));
      await onRefreshShared();
      onNotify(`Restored ${resume.title} (v${resume.version}) to resumes.`);
    } catch (error) {
      onNotify(
        error instanceof Error ? error.message : 'Unable to restore resume.',
        'error'
      );
    } finally {
      setRestoringKey(null);
    }
  };

  return (
    <section className="stripe-container">
      <div className="hero-strip">
        <h1>
          Archive.{' '}
          <span className="headline-muted">
            Review archived applications, companies, and HR contacts and restore them anytime.
          </span>
        </h1>
        <button
          type="button"
          className="btn btn-outline"
          onClick={() => onNavigate('/')}
        >
          ‹ Active applications
        </button>
      </div>

      <div className="careers-split">
        <aside className="filter-rail" aria-label="Archive filters">
          <search>
            <form
              className="rail-form"
              onSubmit={(event) => {
                event.preventDefault();
              }}
            >
              <div className="rail-section">
                <label className="rail-heading" htmlFor="archive-search">
                  Search
                </label>
                <div className="stripe-input-icon">
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </svg>
                  <input
                    id="archive-search"
                    name="q"
                    type="search"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="Search role, company, or HR"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
              </div>

              <div className="rail-section">
                <span className="rail-heading">Filter by</span>
                <div className="rail-controls">
                  <label className="sr-only-label" htmlFor="archive-status-filter">
                    Application status
                  </label>
                  <select
                    id="archive-status-filter"
                    name="status"
                    className="stripe-select"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                  >
                    <option value="ALL">Status: All</option>
                    {APPLICATION_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {status.replaceAll('_', ' ')}
                      </option>
                    ))}
                  </select>

                  <label className="sr-only-label" htmlFor="archive-company-filter">
                    Company
                  </label>
                  <select
                    id="archive-company-filter"
                    name="companyId"
                    className="stripe-select"
                    value={companyFilter}
                    onChange={(e) => setCompanyFilter(e.target.value)}
                  >
                    <option value="ALL">Company: All</option>
                    {companies.map((company) => (
                      <option key={company.id} value={company.id}>
                        {company.name}
                      </option>
                    ))}
                  </select>

                  <label className="sr-only-label" htmlFor="archive-sort-select">
                    Sort applications
                  </label>
                  <select
                    id="archive-sort-select"
                    name="sort"
                    className="stripe-select"
                    value={sortBy}
                    onChange={(e) =>
                      setSortBy(e.target.value as 'recent' | 'company' | 'status')
                    }
                  >
                    <option value="recent">Sort: Recent archived</option>
                    <option value="company">Sort: Company name</option>
                    <option value="status">Sort: Status</option>
                  </select>
                </div>

                <button
                  type="button"
                  className="btn-link reset-link"
                  onClick={handleResetFilters}
                >
                  Reset filters
                </button>
              </div>
            </form>
          </search>
        </aside>

        <div className="rail-content">
          {errorMessage ? (
            <div className="alert-error" role="alert">
              {errorMessage}
            </div>
          ) : null}

          <div className="table-meta-bar">
            <h2 className="table-meta-heading">Archived applications</h2>
            <span className="count-text">
              {loading
                ? 'Loading...'
                : `${archivedJobs.length} ${archivedJobs.length === 1 ? 'application' : 'applications'}`}
            </span>
          </div>

          <DataTable
            tableId="archived-jobs-table"
            captionId="archived-jobs-caption"
            caption="Archived job applications"
            columns={JOB_COLUMNS}
          >
            {!loading && archivedJobs.length === 0 ? (
              <tr>
                <td colSpan={9} className="empty-cell">
                  No archived applications match the current filters.
                </td>
              </tr>
            ) : (
              archivedJobs.map((job) => (
                <tr key={job.id}>
                  <th scope="row">
                    <button
                      type="button"
                      className="role-link-btn"
                      onClick={() => onNavigate(`/jobs/${job.id}`)}
                    >
                      {job.jobTitle}
                    </button>
                    <span className="role-sub">{job.workMode || 'Unspecified'}</span>
                  </th>
                  <td className="company-cell">{job.companyName}</td>
                  <td>
                    {job.websiteUrl ? (
                      <a
                        className="stripe-link"
                        href={job.websiteUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {formatHostPath(job.websiteUrl)}
                      </a>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>
                    {job.jobUrl ? (
                      <a
                        className="stripe-link"
                        href={job.jobUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Job Link ↗
                      </a>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>
                    {job.hrContacts.length > 0 ? (
                      <div className="tag-list">
                        {job.hrContacts.map((hr) => (
                          <span key={hr.id} className="stripe-tag">
                            {hr.fullName}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="role-sub">Unassigned</span>
                    )}
                  </td>
                  <td>
                    {job.resumeDriveUrl ? (
                      <a
                        className="slate-link"
                        href={job.resumeDriveUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {job.resumeTitle || 'Resume'}
                        {job.resumeVersion ? ` (v${job.resumeVersion})` : ''}
                      </a>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>
                    <StatusBadge status={job.status} />
                  </td>
                  <td className="tabular-cell">
                    {job.appliedAt}
                    {job.archivedAt ? (
                      <span className="role-sub">Archived {job.archivedAt.slice(0, 10)}</span>
                    ) : null}
                  </td>
                  <td>
                    <div className="action-cell-group">
                      <button
                        type="button"
                        className="btn-link"
                        aria-label={`View details for ${job.jobTitle} at ${job.companyName}`}
                        onClick={() => onNavigate(`/jobs/${job.id}`)}
                      >
                        View details <span aria-hidden="true">›</span>
                      </button>
                      <button
                        type="button"
                        className="btn-link"
                        aria-label={`Restore ${job.jobTitle} at ${job.companyName}`}
                        disabled={restoringKey === `job:${job.id}`}
                        onClick={() => handleRestoreJob(job)}
                      >
                        {restoringKey === `job:${job.id}` ? 'Restoring...' : 'Restore'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </DataTable>

          <div className="table-meta-bar archive-section-head">
            <h2 className="table-meta-heading">Archived HR contacts</h2>
            <span className="count-text">
              {loading
                ? 'Loading...'
                : `${archivedHrs.length} ${archivedHrs.length === 1 ? 'contact' : 'contacts'}`}
            </span>
          </div>

          <DataTable
            tableId="archived-hrs-table"
            captionId="archived-hrs-caption"
            caption="Archived HR contacts"
            columns={HR_COLUMNS}
          >
            {!loading && archivedHrs.length === 0 ? (
              <tr>
                <td colSpan={8} className="empty-cell">
                  No archived HR contacts match the current filters.
                </td>
              </tr>
            ) : (
              archivedHrs.map((hr) => (
                <tr key={hr.id}>
                  <th scope="row" className="company-cell">
                    <button
                      type="button"
                      className="role-link-btn"
                      onClick={() => onNavigate(`/hrs/${hr.id}`)}
                    >
                      {hr.fullName}
                    </button>
                  </th>
                  <td>{hr.roleTitle || '—'}</td>
                  <td>
                    {hr.companyId && hr.companyName ? (
                      <button
                        type="button"
                        className="role-link-btn"
                        onClick={() => onNavigate(`/companies/${hr.companyId}`)}
                      >
                        {hr.companyName}
                      </button>
                    ) : (
                      hr.companyName || 'Unassigned'
                    )}
                  </td>
                  <td>{hr.email || '—'}</td>
                  <td className="tabular-cell">{hr.phone || '—'}</td>
                  <td>
                    {hr.linkedinUrl ? (
                      <a
                        className="stripe-link"
                        href={hr.linkedinUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Profile ↗
                      </a>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="tabular-cell">
                    {hr.archivedAt ? hr.archivedAt.slice(0, 10) : '—'}
                  </td>
                  <td>
                    <div className="action-cell-group">
                      <button
                        type="button"
                        className="btn-link"
                        aria-label={`View details for ${hr.fullName}`}
                        onClick={() => onNavigate(`/hrs/${hr.id}`)}
                      >
                        View details <span aria-hidden="true">›</span>
                      </button>
                      <button
                        type="button"
                        className="btn-link"
                        aria-label={`Restore ${hr.fullName}`}
                        disabled={restoringKey === `hr:${hr.id}`}
                        onClick={() => handleRestoreHr(hr)}
                      >
                        {restoringKey === `hr:${hr.id}` ? 'Restoring...' : 'Restore'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </DataTable>

          <div className="table-meta-bar archive-section-head">
            <h2 className="table-meta-heading">Archived companies</h2>
            <span className="count-text">
              {loading
                ? 'Loading...'
                : `${archivedCompanies.length} ${archivedCompanies.length === 1 ? 'company' : 'companies'}`}
            </span>
          </div>

          <DataTable
            tableId="archived-companies-table"
            captionId="archived-companies-caption"
            caption="Archived companies"
            columns={COMPANY_COLUMNS}
          >
            {!loading && archivedCompanies.length === 0 ? (
              <tr>
                <td colSpan={7} className="empty-cell">
                  No archived companies match the current filters.
                </td>
              </tr>
            ) : (
              archivedCompanies.map((company) => (
                <tr key={company.id}>
                  <th scope="row" className="company-cell">
                    <button
                      type="button"
                      className="role-link-btn"
                      onClick={() => onNavigate(`/companies/${company.id}`)}
                    >
                      {company.name}
                    </button>
                  </th>
                  <td>{company.industry || '—'}</td>
                  <td>{company.location || '—'}</td>
                  <td>
                    {company.websites.length > 0 ? (
                      <div className="tag-list">
                        {company.websites.map((site) => (
                          <a
                            key={site.id}
                            className="stripe-tag"
                            href={site.url}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {site.label}: {formatHostPath(site.url)}
                          </a>
                        ))}
                      </div>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="tabular-cell">{company.hrCount}</td>
                  <td className="tabular-cell">
                    {company.archivedAt ? company.archivedAt.slice(0, 10) : '—'}
                  </td>
                  <td>
                    <div className="action-cell-group">
                      <button
                        type="button"
                        className="btn-link"
                        aria-label={`View details for ${company.name}`}
                        onClick={() => onNavigate(`/companies/${company.id}`)}
                      >
                        View details <span aria-hidden="true">›</span>
                      </button>
                      <button
                        type="button"
                        className="btn-link"
                        aria-label={`Restore ${company.name}`}
                        disabled={restoringKey === `company:${company.id}`}
                        onClick={() => handleRestoreCompany(company)}
                      >
                        {restoringKey === `company:${company.id}` ? 'Restoring...' : 'Restore'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </DataTable>

          <div className="table-meta-bar archive-section-head">
            <h2 className="table-meta-heading">Archived resumes</h2>
            <span className="count-text">
              {loading
                ? 'Loading...'
                : `${archivedResumes.length} ${archivedResumes.length === 1 ? 'resume' : 'resumes'}`}
            </span>
          </div>

          <DataTable
            tableId="archived-resumes-table"
            captionId="archived-resumes-caption"
            caption="Archived resumes"
            columns={RESUME_COLUMNS}
          >
            {!loading && archivedResumes.length === 0 ? (
              <tr>
                <td colSpan={7} className="empty-cell">
                  No archived resumes match the current filters.
                </td>
              </tr>
            ) : (
              archivedResumes.map((resume) => (
                <tr key={resume.id}>
                  <th scope="row" className="company-cell">
                    {resume.title}
                  </th>
                  <td>
                    <span className="version-tag">v{resume.version}</span>
                  </td>
                  <td>{resume.fileName}</td>
                  <td className="tabular-cell">
                    {resume.fileSizeBytes > 0
                      ? `${Math.max(1, Math.round(resume.fileSizeBytes / 1024))} KB`
                      : 'Drive link'}
                  </td>
                  <td className="tabular-cell">{resume.applicationCount}</td>
                  <td className="tabular-cell">
                    {resume.archivedAt ? resume.archivedAt.slice(0, 10) : '—'}
                  </td>
                  <td>
                    <div className="action-cell-group">
                      <a
                        className="stripe-link"
                        href={resume.driveUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Drive ↗
                      </a>
                      <button
                        type="button"
                        className="btn-link"
                        aria-label={`Restore ${resume.title} v${resume.version}`}
                        disabled={restoringKey === `resume:${resume.id}`}
                        onClick={() => handleRestoreResume(resume)}
                      >
                        {restoringKey === `resume:${resume.id}` ? 'Restoring...' : 'Restore'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </DataTable>
        </div>
      </div>
    </section>
  );
}
