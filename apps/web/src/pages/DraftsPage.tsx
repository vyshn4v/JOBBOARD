import { useEffect, useState } from 'react';
import { fetchJobApplicationsPage } from '../api/jobsApi.js';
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

interface DraftsPageProps {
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
  { key: 'status', label: 'Intended Status' },
  { key: 'updated', label: 'Updated' },
  { key: 'action', label: 'Action' }
];

function formatHostPath(url: string): string {
  return url.replace(/^https?:\/\//, '').replace(/\/$/, '');
}

function formatDateOnly(iso: string): string {
  return iso.slice(0, 10);
}

export function DraftsPage({ companies, onNavigate }: DraftsPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [companyFilter, setCompanyFilter] = useState('ALL');
  const [archivedFilter, setArchivedFilter] = useState<'active' | 'archived'>('active');
  const [sortBy, setSortBy] = useState<'recent' | 'company' | 'status'>('recent');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [drafts, setDrafts] = useState<JobApplicationListItemDto[]>([]);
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
            draft: true,
            archived: archivedFilter === 'archived',
            status: statusFilter,
            companyId: companyFilter,
            query: searchQuery,
            sort: sortBy,
            page,
            limit
          },
          controller.signal
        );
        setDrafts(res.items);
        setTotal(res.total);
        setTotalPages(res.totalPages);
        if (res.page !== page) {
          setPage(res.page);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Unable to load draft applications.'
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
  }, [searchQuery, statusFilter, companyFilter, archivedFilter, sortBy, page, limit]);

  const handleResetFilters = () => {
    setSearchQuery('');
    setStatusFilter('ALL');
    setCompanyFilter('ALL');
    setArchivedFilter('active');
    setSortBy('recent');
    setPage(1);
  };

  return (
    <section className="stripe-container">
      <div className="hero-strip">
        <h1>
          Draft applications.{' '}
          <span className="headline-muted">
            Review Muse drafts, attach a Drive resume, and move ready roles to Applications.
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
        <aside className="filter-rail" aria-label="Draft application filters">
          <search>
            <form
              className="rail-form"
              onSubmit={(event) => {
                event.preventDefault();
              }}
            >
              <div className="rail-section">
                <label className="rail-heading" htmlFor="drafts-search">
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
                    id="drafts-search"
                    name="q"
                    type="search"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="Search draft role, company, or HR"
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
                  <label className="sr-only-label" htmlFor="drafts-view-filter">
                    Draft state
                  </label>
                  <select
                    id="drafts-view-filter"
                    name="archived"
                    className="stripe-select"
                    value={archivedFilter}
                    onChange={(e) => {
                      setArchivedFilter(e.target.value as 'active' | 'archived');
                      setPage(1);
                    }}
                  >
                    <option value="active">State: Active drafts</option>
                    <option value="archived">State: Archived drafts</option>
                  </select>

                  <label className="sr-only-label" htmlFor="drafts-status-filter">
                    Intended status
                  </label>
                  <select
                    id="drafts-status-filter"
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

                  <label className="sr-only-label" htmlFor="drafts-company-filter">
                    Company
                  </label>
                  <select
                    id="drafts-company-filter"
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

                  <label className="sr-only-label" htmlFor="drafts-sort-select">
                    Sort by
                  </label>
                  <select
                    id="drafts-sort-select"
                    name="sort"
                    className="stripe-select"
                    value={sortBy}
                    onChange={(e) => {
                      setSortBy(e.target.value as 'recent' | 'company' | 'status');
                      setPage(1);
                    }}
                  >
                    <option value="recent">Sort: Recently updated</option>
                    <option value="company">Sort: Company name</option>
                    <option value="status">Sort: Intended status</option>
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
                ? 'Loading drafts...'
                : formatPaginationSummary(
                    'draft',
                    'drafts',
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
            tableId="drafts-table"
            captionId="drafts-table-caption"
            caption="Draft job applications awaiting review and resume attachment"
            columns={COLUMNS}
          >
            {!loading && drafts.length === 0 ? (
              <tr>
                <td colSpan={9} className="empty-cell">
                  {archivedFilter === 'archived'
                    ? 'No archived draft applications match the current filters.'
                    : 'No draft applications yet. Drafts sent by Muse will appear here for review.'}
                </td>
              </tr>
            ) : (
              drafts.map((draft) => {
                const source = draft.source === 'muse' ? 'muse' : 'web';
                return (
                  <tr key={draft.id}>
                    <th scope="row">
                      <button
                        type="button"
                        className="role-link-btn"
                        onClick={() => onNavigate(`/drafts/${draft.id}`)}
                      >
                        {draft.jobTitle}
                      </button>
                      <div className="draft-row-meta">
                        <span className={`source-tag source-tag-${source}`}>
                          {source === 'muse' ? 'Muse' : 'Web'}
                        </span>
                        <span className="role-sub">{draft.workMode || 'Unspecified'}</span>
                      </div>
                    </th>
                    <td className="company-cell">{draft.companyName}</td>
                    <td>
                      {draft.websiteUrl ? (
                        <a
                          className="stripe-link"
                          href={draft.websiteUrl}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {formatHostPath(draft.websiteUrl)}
                        </a>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      {draft.jobUrl ? (
                        <a
                          className="stripe-link"
                          href={draft.jobUrl}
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
                      {draft.hrContacts.length > 0 ? (
                        <div className="tag-list">
                          {draft.hrContacts.map((hr) => (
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
                      {draft.resumeDriveUrl ? (
                        <div className="draft-row-meta">
                          <a
                            className="slate-link"
                            href={draft.resumeDriveUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {draft.resumeTitle || 'Resume'}
                            {draft.resumeVersion ? ` (v${draft.resumeVersion})` : ''}
                          </a>
                          <span className="resume-ready-tag">Ready</span>
                        </div>
                      ) : (
                        <span className="resume-missing-tag">Missing — required</span>
                      )}
                    </td>
                    <td>
                      <StatusBadge status={draft.status} />
                    </td>
                    <td className="tabular-cell">{formatDateOnly(draft.updatedAt)}</td>
                    <td>
                      <div className="action-cell-group">
                        <button
                          type="button"
                          className="btn-link"
                          aria-label={`View ${draft.jobTitle} at ${draft.companyName}`}
                          onClick={() => onNavigate(`/drafts/${draft.id}`)}
                        >
                          View <span aria-hidden="true">›</span>
                        </button>
                        {draft.archivedAt === null ? (
                          <button
                            type="button"
                            className="btn-link"
                            aria-label={`Edit ${draft.jobTitle} at ${draft.companyName}`}
                            onClick={() => onNavigate(`/drafts/${draft.id}/edit`)}
                          >
                            Edit
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </DataTable>

          <div className="table-pagination-wrap">
            <PaginationBar
              ariaLabel="Draft applications pagination"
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
