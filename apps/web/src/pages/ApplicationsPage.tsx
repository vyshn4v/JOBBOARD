import { useEffect, useState } from 'react';
import { fetchJobApplicationsPage } from '../api/jobsApi.js';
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
  type JobApplicationListItemDto
} from '../types/index.js';

interface ApplicationsPageProps {
  companies: CompanyDto[];
  onNavigate: (path: string) => void;
}

const COLUMNS: DataTableColumn[] = [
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

function formatHostPath(url: string): string {
  return url.replace(/^https?:\/\//, '').replace(/\/$/, '');
}

export function ApplicationsPage({ companies, onNavigate }: ApplicationsPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [companyFilter, setCompanyFilter] = useState('ALL');
  const [cautionFilter, setCautionFilter] = useState<'ALL' | 'CAUTIOUS' | 'CLEAR'>('ALL');
  const [sortBy, setSortBy] = useState<'recent' | 'company' | 'status'>('recent');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [jobs, setJobs] = useState<JobApplicationListItemDto[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const res = await fetchJobApplicationsPage(
          {
            status: statusFilter,
            companyId: companyFilter,
            query: searchQuery,
            sort: sortBy,
            ...(cautionFilter === 'CAUTIOUS'
              ? { cautious: true }
              : cautionFilter === 'CLEAR'
                ? { cautious: false }
                : {}),
            page,
            limit
          },
          controller.signal
        );
        setJobs(res.items);
        setTotal(res.total);
        setTotalPages(res.totalPages);
        if (res.page !== page) {
          setPage(res.page);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Unable to load applications.'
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
  }, [searchQuery, statusFilter, companyFilter, cautionFilter, sortBy, page, limit]);

  const handleResetFilters = () => {
    setSearchQuery('');
    setStatusFilter('ALL');
    setCompanyFilter('ALL');
    setCautionFilter('ALL');
    setSortBy('recent');
    setPage(1);
  };

  return (
    <section className="stripe-container">
      <div className="hero-strip">
        <h1>
          Job applications.{' '}
          <span className="headline-muted">
            Search roles, company websites, HR contacts, and Drive resumes.
          </span>
        </h1>
        <button
          type="button"
          className="btn btn-stripe"
          onClick={() => onNavigate('/log')}
        >
          + Log application
        </button>
      </div>

      <div className="careers-split">
        <aside className="filter-rail" aria-label="Application filters">
          <search>
            <form
              className="rail-form"
              onSubmit={(event) => {
                event.preventDefault();
              }}
            >
              <div className="rail-section">
                <label className="rail-heading" htmlFor="jobs-search">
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
                    id="jobs-search"
                    name="q"
                    type="search"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="Search for a role or HR"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>
              </div>

              <div className="rail-section">
                <span className="rail-heading">Filter by</span>
                <div className="rail-controls">
                  <label className="sr-only-label" htmlFor="jobs-status-filter">
                    Status
                  </label>
                  <select
                    id="jobs-status-filter"
                    name="status"
                    className="stripe-select"
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="ALL">Status: All</option>
                    {APPLICATION_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {status.replaceAll('_', ' ')}
                      </option>
                    ))}
                  </select>

                  <label className="sr-only-label" htmlFor="jobs-company-filter">
                    Company
                  </label>
                  <select
                    id="jobs-company-filter"
                    name="companyId"
                    className="stripe-select"
                    value={companyFilter}
                    onChange={(e) => {
                      setCompanyFilter(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="ALL">Company: All</option>
                    {companies.map((company) => (
                      <option key={company.id} value={company.id}>
                        {company.name}
                      </option>
                    ))}
                  </select>

                  <label className="sr-only-label" htmlFor="jobs-caution-filter">
                    Caution flag
                  </label>
                  <select
                    id="jobs-caution-filter"
                    name="cautious"
                    className="stripe-select"
                    value={cautionFilter}
                    onChange={(e) => {
                      setCautionFilter(e.target.value as 'ALL' | 'CAUTIOUS' | 'CLEAR');
                      setPage(1);
                    }}
                  >
                    <option value="ALL">Caution: All</option>
                    <option value="CAUTIOUS">Caution: Flagged only</option>
                    <option value="CLEAR">Caution: Not flagged</option>
                  </select>

                  <label className="sr-only-label" htmlFor="jobs-sort-select">
                    Sort by
                  </label>
                  <select
                    id="jobs-sort-select"
                    name="sort"
                    className="stripe-select"
                    value={sortBy}
                    onChange={(e) => {
                      setSortBy(e.target.value as 'recent' | 'company' | 'status');
                      setPage(1);
                    }}
                  >
                    <option value="recent">Sort: Recent applied</option>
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
          <div className="table-meta-bar lc-meta-wrap">
            <span className="count-text">
              {loading
                ? 'Loading applications...'
                : formatPaginationSummary(
                    'application',
                    'applications',
                    total,
                    page,
                    limit,
                    totalPages
                  )}
            </span>
            <PerPageSelect
              value={limit}
              disabled={loading}
              onChange={(nextLimit) => {
                setLimit(nextLimit);
                setPage(1);
              }}
            />
          </div>

          {errorMessage ? (
            <div className="alert-error" role="alert">
              {errorMessage}
            </div>
          ) : null}

          <DataTable
            tableId="jobs-table"
            captionId="jobs-table-caption"
            caption="Logged job applications"
            columns={COLUMNS}
          >
            {!loading && jobs.length === 0 ? (
              <tr>
                <td colSpan={9} className="empty-cell">
                  No job applications match the current filters.
                </td>
              </tr>
            ) : (
              jobs.map((job) => (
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
                  <td className="tabular-cell">{job.appliedAt}</td>
                  <td>
                    <button
                      type="button"
                      className="btn-link"
                      aria-label={`View details for ${job.jobTitle} at ${job.companyName}`}
                      onClick={() => onNavigate(`/jobs/${job.id}`)}
                    >
                      View details <span aria-hidden="true">›</span>
                    </button>
                  </td>
                </tr>
              ))
            )}
          </DataTable>

          <div className="table-pagination-wrap">
            <PaginationBar
              ariaLabel="Applications pagination"
              page={page}
              totalPages={totalPages}
              total={total}
              loading={loading}
              onPageChange={setPage}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
