import { useCallback, useEffect, useState } from 'react';
import { fetchCompaniesPage, setCompanyArchived } from '../api/companiesApi.js';
import { fetchHrContactsPage, setHrContactArchived } from '../api/hrsApi.js';
import { fetchJobApplicationsPage, setJobApplicationArchived } from '../api/jobsApi.js';
import { fetchResumesPage, setResumeArchived } from '../api/resumesApi.js';
import { CautionBadge } from '../components/common/CautionBadge.js';
import { DataTable, type DataTableColumn } from '../components/common/DataTable.js';
import {
  PaginationBar,
  PerPageSelect,
  formatPaginationSummary
} from '../components/common/PaginationBar.js';
import { StatusBadge } from '../components/common/StatusBadge.js';
import {
  APPLICATION_STATUSES,
  type CompanyDto,
  type HrContactDto,
  type JobApplicationListItemDto,
  type ResumeDto
} from '../types/index.js';
import { getHrCompanies } from '../utils/hrCompanies.js';
import { getHrEmails, getHrPhones } from '../utils/hrContacts.js';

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

  const [jobsPage, setJobsPage] = useState(1);
  const [jobsLimit, setJobsLimit] = useState(10);
  const [archivedJobs, setArchivedJobs] = useState<JobApplicationListItemDto[]>([]);
  const [jobsTotal, setJobsTotal] = useState(0);
  const [jobsTotalPages, setJobsTotalPages] = useState(1);
  const [jobsLoading, setJobsLoading] = useState(true);

  const [hrsPage, setHrsPage] = useState(1);
  const [hrsLimit, setHrsLimit] = useState(10);
  const [archivedHrs, setArchivedHrs] = useState<HrContactDto[]>([]);
  const [hrsTotal, setHrsTotal] = useState(0);
  const [hrsTotalPages, setHrsTotalPages] = useState(1);
  const [hrsLoading, setHrsLoading] = useState(true);

  const [companiesPage, setCompaniesPage] = useState(1);
  const [companiesLimit, setCompaniesLimit] = useState(10);
  const [archivedCompanies, setArchivedCompanies] = useState<CompanyDto[]>([]);
  const [companiesTotal, setCompaniesTotal] = useState(0);
  const [companiesTotalPages, setCompaniesTotalPages] = useState(1);
  const [companiesLoading, setCompaniesLoading] = useState(true);

  const [resumesPage, setResumesPage] = useState(1);
  const [resumesLimit, setResumesLimit] = useState(10);
  const [archivedResumes, setArchivedResumes] = useState<ResumeDto[]>([]);
  const [resumesTotal, setResumesTotal] = useState(0);
  const [resumesTotalPages, setResumesTotalPages] = useState(1);
  const [resumesLoading, setResumesLoading] = useState(true);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [restoringKey, setRestoringKey] = useState<string | null>(null);

  const loadJobs = useCallback(
    async (signal?: AbortSignal) => {
      setJobsLoading(true);
      try {
        const res = await fetchJobApplicationsPage(
          {
            status: statusFilter,
            companyId: companyFilter,
            query: searchQuery,
            sort: sortBy,
            archived: true,
            page: jobsPage,
            limit: jobsLimit
          },
          signal
        );
        setArchivedJobs(res.items);
        setJobsTotal(res.total);
        setJobsTotalPages(res.totalPages);
        if (res.page !== jobsPage) {
          setJobsPage(res.page);
        }
      } catch (error) {
        if (!signal?.aborted) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Unable to load archived applications.'
          );
        }
      } finally {
        if (!signal?.aborted) {
          setJobsLoading(false);
        }
      }
    },
    [statusFilter, companyFilter, searchQuery, sortBy, jobsPage, jobsLimit]
  );

  const loadHrs = useCallback(
    async (signal?: AbortSignal) => {
      setHrsLoading(true);
      try {
        const res = await fetchHrContactsPage(
          {
            archived: true,
            query: searchQuery,
            companyId: companyFilter,
            page: hrsPage,
            limit: hrsLimit
          },
          signal
        );
        setArchivedHrs(res.items);
        setHrsTotal(res.total);
        setHrsTotalPages(res.totalPages);
        if (res.page !== hrsPage) {
          setHrsPage(res.page);
        }
      } catch (error) {
        if (!signal?.aborted) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Unable to load archived HR contacts.'
          );
        }
      } finally {
        if (!signal?.aborted) {
          setHrsLoading(false);
        }
      }
    },
    [searchQuery, companyFilter, hrsPage, hrsLimit]
  );

  const loadCompanies = useCallback(
    async (signal?: AbortSignal) => {
      setCompaniesLoading(true);
      try {
        const res = await fetchCompaniesPage(
          {
            archived: true,
            query: searchQuery,
            page: companiesPage,
            limit: companiesLimit
          },
          signal
        );
        setArchivedCompanies(res.items);
        setCompaniesTotal(res.total);
        setCompaniesTotalPages(res.totalPages);
        if (res.page !== companiesPage) {
          setCompaniesPage(res.page);
        }
      } catch (error) {
        if (!signal?.aborted) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Unable to load archived companies.'
          );
        }
      } finally {
        if (!signal?.aborted) {
          setCompaniesLoading(false);
        }
      }
    },
    [searchQuery, companiesPage, companiesLimit]
  );

  const loadResumes = useCallback(
    async (signal?: AbortSignal) => {
      setResumesLoading(true);
      try {
        const res = await fetchResumesPage(
          {
            archived: true,
            query: searchQuery,
            page: resumesPage,
            limit: resumesLimit
          },
          signal
        );
        setArchivedResumes(res.items);
        setResumesTotal(res.total);
        setResumesTotalPages(res.totalPages);
        if (res.page !== resumesPage) {
          setResumesPage(res.page);
        }
      } catch (error) {
        if (!signal?.aborted) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Unable to load archived resumes.'
          );
        }
      } finally {
        if (!signal?.aborted) {
          setResumesLoading(false);
        }
      }
    },
    [searchQuery, resumesPage, resumesLimit]
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setErrorMessage(null);
      void loadJobs(controller.signal);
    }, 120);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadJobs]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void loadHrs(controller.signal);
    }, 120);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadHrs]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void loadCompanies(controller.signal);
    }, 120);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadCompanies]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void loadResumes(controller.signal);
    }, 120);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadResumes]);

  const handleResetFilters = () => {
    setSearchQuery('');
    setStatusFilter('ALL');
    setCompanyFilter('ALL');
    setSortBy('recent');
    setJobsPage(1);
    setHrsPage(1);
    setCompaniesPage(1);
    setResumesPage(1);
  };

  const handleRestoreJob = async (job: JobApplicationListItemDto) => {
    setRestoringKey(`job:${job.id}`);
    try {
      await setJobApplicationArchived(job.id, false);
      await loadJobs();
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
      await Promise.all([loadHrs(), onRefreshShared()]);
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
      await Promise.all([loadCompanies(), onRefreshShared()]);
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
      await Promise.all([loadResumes(), onRefreshShared()]);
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
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setJobsPage(1);
                      setHrsPage(1);
                      setCompaniesPage(1);
                      setResumesPage(1);
                    }}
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
                    onChange={(e) => {
                      setStatusFilter(e.target.value);
                      setJobsPage(1);
                    }}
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
                    onChange={(e) => {
                      setCompanyFilter(e.target.value);
                      setJobsPage(1);
                      setHrsPage(1);
                    }}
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
                    onChange={(e) => {
                      setSortBy(e.target.value as 'recent' | 'company' | 'status');
                      setJobsPage(1);
                    }}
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

          <div className="table-meta-bar lc-meta-wrap">
            <h2 className="table-meta-heading">Archived applications</h2>
            <div className="action-cell-group">
              <span className="count-text">
                {jobsLoading
                  ? 'Loading...'
                  : formatPaginationSummary(
                      'application',
                      'applications',
                      jobsTotal,
                      jobsPage,
                      jobsLimit,
                      jobsTotalPages
                    )}
              </span>
              <PerPageSelect
                value={jobsLimit}
                disabled={jobsLoading}
                onChange={(nextLimit) => {
                  setJobsLimit(nextLimit);
                  setJobsPage(1);
                }}
              />
            </div>
          </div>

          <DataTable
            tableId="archived-jobs-table"
            captionId="archived-jobs-caption"
            caption="Archived job applications"
            columns={JOB_COLUMNS}
          >
            {!jobsLoading && archivedJobs.length === 0 ? (
              <tr>
                <td colSpan={9} className="empty-cell">
                  No archived applications match the current filters.
                </td>
              </tr>
            ) : (
              archivedJobs.map((job) => (
                <tr key={job.id} className={job.cautionedAt ? 'is-cautious' : undefined}>
                  <th scope="row">
                    <button
                      type="button"
                      className="role-link-btn"
                      onClick={() => onNavigate(`/jobs/${job.id}`)}
                    >
                      {job.jobTitle}
                    </button>
                    <span className="role-sub">{job.workMode || 'Unspecified'}</span>
                    {job.cautionedAt ? (
                      <div className="caution-row-meta">
                        <CautionBadge />
                        {job.cautionReason ? (
                          <span className="caution-row-reason">{job.cautionReason}</span>
                        ) : null}
                      </div>
                    ) : null}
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

          <div className="table-pagination-wrap">
            <PaginationBar
              ariaLabel="Archived applications pagination"
              page={jobsPage}
              totalPages={jobsTotalPages}
              total={jobsTotal}
              loading={jobsLoading}
              onPageChange={setJobsPage}
            />
          </div>

          <div className="table-meta-bar archive-section-head lc-meta-wrap">
            <h2 className="table-meta-heading">Archived HR contacts</h2>
            <div className="action-cell-group">
              <span className="count-text">
                {hrsLoading
                  ? 'Loading...'
                  : formatPaginationSummary(
                      'contact',
                      'contacts',
                      hrsTotal,
                      hrsPage,
                      hrsLimit,
                      hrsTotalPages
                    )}
              </span>
              <PerPageSelect
                value={hrsLimit}
                disabled={hrsLoading}
                onChange={(nextLimit) => {
                  setHrsLimit(nextLimit);
                  setHrsPage(1);
                }}
              />
            </div>
          </div>

          <DataTable
            tableId="archived-hrs-table"
            captionId="archived-hrs-caption"
            caption="Archived HR contacts"
            columns={HR_COLUMNS}
          >
            {!hrsLoading && archivedHrs.length === 0 ? (
              <tr>
                <td colSpan={8} className="empty-cell">
                  No archived HR contacts match the current filters.
                </td>
              </tr>
            ) : (
              archivedHrs.map((hr) => (
                <tr key={hr.id} className={hr.cautiousApplicationCount > 0 ? 'is-cautious' : undefined}>
                  <th scope="row" className="company-cell">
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
                  </th>
                  <td>{hr.roleTitle || '—'}</td>
                  <td>
                    {(() => {
                      const hrCompanies = getHrCompanies(hr);
                      if (hrCompanies.length === 0) {
                        return 'Unassigned';
                      }
                      return (
                        <div className="tag-list">
                          {hrCompanies.map((company) => (
                            <button
                              key={company.id}
                              type="button"
                              className={`stripe-tag company-tag-btn${
                                company.cautiousApplicationCount > 0 ? ' caution-company-tag' : ''
                              }`}
                              onClick={() => onNavigate(`/companies/${company.id}`)}
                            >
                              {company.name}
                            </button>
                          ))}
                        </div>
                      );
                    })()}
                  </td>
                  <td>
                    {(() => {
                      const emails = getHrEmails(hr);
                      if (emails.length === 0) {
                        return '—';
                      }
                      return (
                        <div className="contact-value-stack">
                          {emails.map((email) => (
                            <span key={email}>{email}</span>
                          ))}
                        </div>
                      );
                    })()}
                  </td>
                  <td className="tabular-cell">
                    {(() => {
                      const phones = getHrPhones(hr);
                      if (phones.length === 0) {
                        return '—';
                      }
                      return (
                        <div className="contact-value-stack">
                          {phones.map((phone) => (
                            <span key={phone}>{phone}</span>
                          ))}
                        </div>
                      );
                    })()}
                  </td>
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

          <div className="table-pagination-wrap">
            <PaginationBar
              ariaLabel="Archived HR contacts pagination"
              page={hrsPage}
              totalPages={hrsTotalPages}
              total={hrsTotal}
              loading={hrsLoading}
              onPageChange={setHrsPage}
            />
          </div>

          <div className="table-meta-bar archive-section-head lc-meta-wrap">
            <h2 className="table-meta-heading">Archived companies</h2>
            <div className="action-cell-group">
              <span className="count-text">
                {companiesLoading
                  ? 'Loading...'
                  : formatPaginationSummary(
                      'company',
                      'companies',
                      companiesTotal,
                      companiesPage,
                      companiesLimit,
                      companiesTotalPages
                    )}
              </span>
              <PerPageSelect
                value={companiesLimit}
                disabled={companiesLoading}
                onChange={(nextLimit) => {
                  setCompaniesLimit(nextLimit);
                  setCompaniesPage(1);
                }}
              />
            </div>
          </div>

          <DataTable
            tableId="archived-companies-table"
            captionId="archived-companies-caption"
            caption="Archived companies"
            columns={COMPANY_COLUMNS}
          >
            {!companiesLoading && archivedCompanies.length === 0 ? (
              <tr>
                <td colSpan={7} className="empty-cell">
                  No archived companies match the current filters.
                </td>
              </tr>
            ) : (
              archivedCompanies.map((company) => (
                <tr
                  key={company.id}
                  className={company.cautiousApplicationCount > 0 ? 'is-cautious' : undefined}
                >
                  <th scope="row" className="company-cell">
                    <div className="caution-inline-row">
                      <button
                        type="button"
                        className="role-link-btn"
                        onClick={() => onNavigate(`/companies/${company.id}`)}
                      >
                        {company.name}
                      </button>
                      {company.cautiousApplicationCount > 0 ? (
                        <CautionBadge count={company.cautiousApplicationCount} />
                      ) : null}
                    </div>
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

          <div className="table-pagination-wrap">
            <PaginationBar
              ariaLabel="Archived companies pagination"
              page={companiesPage}
              totalPages={companiesTotalPages}
              total={companiesTotal}
              loading={companiesLoading}
              onPageChange={setCompaniesPage}
            />
          </div>

          <div className="table-meta-bar archive-section-head lc-meta-wrap">
            <h2 className="table-meta-heading">Archived resumes</h2>
            <div className="action-cell-group">
              <span className="count-text">
                {resumesLoading
                  ? 'Loading...'
                  : formatPaginationSummary(
                      'resume',
                      'resumes',
                      resumesTotal,
                      resumesPage,
                      resumesLimit,
                      resumesTotalPages
                    )}
              </span>
              <PerPageSelect
                value={resumesLimit}
                disabled={resumesLoading}
                onChange={(nextLimit) => {
                  setResumesLimit(nextLimit);
                  setResumesPage(1);
                }}
              />
            </div>
          </div>

          <DataTable
            tableId="archived-resumes-table"
            captionId="archived-resumes-caption"
            caption="Archived resumes"
            columns={RESUME_COLUMNS}
          >
            {!resumesLoading && archivedResumes.length === 0 ? (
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

          <div className="table-pagination-wrap">
            <PaginationBar
              ariaLabel="Archived resumes pagination"
              page={resumesPage}
              totalPages={resumesTotalPages}
              total={resumesTotal}
              loading={resumesLoading}
              onPageChange={setResumesPage}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
