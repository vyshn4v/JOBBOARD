import { useCallback, useEffect, useState } from 'react';
import { fetchCompaniesPage, type CompanySortOption } from '../api/companiesApi.js';
import { CautionBadge } from '../components/common/CautionBadge.js';
import { DataTable, type DataTableColumn } from '../components/common/DataTable.js';
import {
  PaginationBar,
  PerPageSelect,
  formatPaginationSummary
} from '../components/common/PaginationBar.js';
import { CompanyModal } from '../components/modals/CompanyModal.js';
import type { CompanyDto } from '../types/index.js';

interface CompaniesPageProps {
  onNavigate: (path: string) => void;
  onRefresh: () => Promise<void>;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

const COLUMNS: DataTableColumn[] = [
  { key: 'company', label: 'Company' },
  { key: 'industry', label: 'Industry' },
  { key: 'location', label: 'Location' },
  { key: 'websites', label: 'Websites' },
  { key: 'hrs', label: 'HRs' },
  { key: 'apps', label: 'Apps' },
  { key: 'action', label: 'Action' }
];

function formatHostPath(url: string): string {
  return url.replace(/^https?:\/\//, '').replace(/\/$/, '');
}

export function CompaniesPage({
  onNavigate,
  onRefresh,
  onNotify
}: CompaniesPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [cautionFilter, setCautionFilter] = useState<'ALL' | 'CAUTIOUS' | 'CLEAR'>('ALL');
  const [applicationsFilter, setApplicationsFilter] = useState<'ALL' | 'WITH_APPS' | 'NO_APPS'>('ALL');
  const [sortBy, setSortBy] = useState<CompanySortOption>('name');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [items, setItems] = useState<CompanyDto[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [addCompanyOpen, setAddCompanyOpen] = useState(false);

  const loadCompanies = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const res = await fetchCompaniesPage(
          {
            query: searchQuery,
            ...(cautionFilter === 'CAUTIOUS'
              ? { cautious: true }
              : cautionFilter === 'CLEAR'
                ? { cautious: false }
                : {}),
            ...(applicationsFilter === 'WITH_APPS'
              ? { hasApplications: true }
              : applicationsFilter === 'NO_APPS'
                ? { hasApplications: false }
                : {}),
            sort: sortBy,
            page,
            limit
          },
          signal
        );
        setItems(res.items);
        setTotal(res.total);
        setTotalPages(res.totalPages);
        if (res.page !== page) {
          setPage(res.page);
        }
      } catch (error) {
        if (!signal?.aborted) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Unable to load companies.'
          );
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [searchQuery, cautionFilter, applicationsFilter, sortBy, page, limit]
  );

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    cautionFilter !== 'ALL' ||
    applicationsFilter !== 'ALL' ||
    sortBy !== 'name';

  const handleResetFilters = () => {
    setSearchQuery('');
    setCautionFilter('ALL');
    setApplicationsFilter('ALL');
    setSortBy('name');
    setPage(1);
  };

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

  return (
    <section className="stripe-container">
      <div className="hero-strip">
        <h1>
          Companies.{' '}
          <span className="headline-muted">
            Directory of saved companies and their website links.
          </span>
        </h1>
        <button
          type="button"
          className="btn btn-stripe"
          onClick={() => setAddCompanyOpen(true)}
        >
          + Add company
        </button>
      </div>

      <div className="careers-split">
        <aside className="filter-rail" aria-label="Company filters">
          <search>
            <form
              className="rail-form"
              onSubmit={(event) => {
                event.preventDefault();
              }}
            >
              <div className="rail-section">
                <label className="rail-heading" htmlFor="companies-search">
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
                    id="companies-search"
                    name="q"
                    type="search"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="Search company or website"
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
                  <label className="sr-only-label" htmlFor="companies-caution-filter">
                    Caution flag
                  </label>
                  <select
                    id="companies-caution-filter"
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

                  <label className="sr-only-label" htmlFor="companies-applications-filter">
                    Applications
                  </label>
                  <select
                    id="companies-applications-filter"
                    name="hasApplications"
                    className="stripe-select"
                    value={applicationsFilter}
                    onChange={(e) => {
                      setApplicationsFilter(e.target.value as 'ALL' | 'WITH_APPS' | 'NO_APPS');
                      setPage(1);
                    }}
                  >
                    <option value="ALL">Applications: All</option>
                    <option value="WITH_APPS">Applications: Has apps</option>
                    <option value="NO_APPS">Applications: No apps</option>
                  </select>

                  <label className="sr-only-label" htmlFor="companies-sort-select">
                    Sort by
                  </label>
                  <select
                    id="companies-sort-select"
                    name="sort"
                    className="stripe-select"
                    value={sortBy}
                    onChange={(e) => {
                      setSortBy(e.target.value as CompanySortOption);
                      setPage(1);
                    }}
                  >
                    <option value="name">Sort: Company name</option>
                    <option value="recent">Sort: Most recent</option>
                    <option value="apps">Sort: Most applications</option>
                    <option value="cautious">Sort: Most cautious</option>
                  </select>
                </div>

                {hasActiveFilters ? (
                  <button
                    type="button"
                    className="btn-link reset-link"
                    onClick={handleResetFilters}
                  >
                    Reset filters
                  </button>
                ) : null}
              </div>
            </form>
          </search>
        </aside>

        <div className="rail-content">
          <div className="table-meta-bar lc-meta-wrap">
            <span className="count-text">
              {loading
                ? 'Loading companies...'
                : formatPaginationSummary('company', 'companies', total, page, limit, totalPages)}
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
            tableId="companies-table"
            captionId="companies-table-caption"
            caption="Companies and linked websites"
            columns={COLUMNS}
          >
            {!loading && items.length === 0 ? (
              <tr>
                <td colSpan={7} className="empty-cell">
                  No companies match the current filters.
                </td>
              </tr>
            ) : (
              items.map((company) => (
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
                  <td className="tabular-cell">{company.applicationCount}</td>
                  <td>
                    <button
                      type="button"
                      className="btn-link"
                      aria-label={`View details for ${company.name}`}
                      onClick={() => onNavigate(`/companies/${company.id}`)}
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
              ariaLabel="Companies pagination"
              page={page}
              totalPages={totalPages}
              total={total}
              loading={loading}
              onPageChange={setPage}
            />
          </div>
        </div>
      </div>

      <CompanyModal
        open={addCompanyOpen}
        onClose={() => setAddCompanyOpen(false)}
        onCreated={async () => {
          await Promise.all([onRefresh(), loadCompanies()]);
        }}
        onNotify={onNotify}
      />
    </section>
  );
}
