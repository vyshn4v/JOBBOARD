import { useCallback, useEffect, useState } from 'react';
import { fetchHrContactsPage } from '../api/hrsApi.js';
import { CautionBadge } from '../components/common/CautionBadge.js';
import { DataTable, type DataTableColumn } from '../components/common/DataTable.js';
import {
  PaginationBar,
  PerPageSelect,
  formatPaginationSummary
} from '../components/common/PaginationBar.js';
import { HrModal } from '../components/modals/HrModal.js';
import type { CompanyDto, HrContactDto } from '../types/index.js';
import { getHrCompanies } from '../utils/hrCompanies.js';
import { getHrEmails, getHrPhones } from '../utils/hrContacts.js';

interface HrContactsPageProps {
  companies: CompanyDto[];
  onNavigate: (path: string) => void;
  onRefresh: () => Promise<void>;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

const COLUMNS: DataTableColumn[] = [
  { key: 'contact', label: 'Contact' },
  { key: 'role', label: 'Role' },
  { key: 'company', label: 'Company' },
  { key: 'email', label: 'Email' },
  { key: 'phone', label: 'Phone' },
  { key: 'linkedin', label: 'LinkedIn' },
  { key: 'apps', label: 'Apps' },
  { key: 'action', label: 'Action' }
];

export function HrContactsPage({
  companies,
  onNavigate,
  onRefresh,
  onNotify
}: HrContactsPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [companyFilter, setCompanyFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [items, setItems] = useState<HrContactDto[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);

  const loadHrs = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const res = await fetchHrContactsPage(
          {
            query: searchQuery,
            companyId: companyFilter,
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
            error instanceof Error ? error.message : 'Unable to load HR contacts.'
          );
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [searchQuery, companyFilter, page, limit]
  );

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

  return (
    <section className="stripe-container">
      <div className="hero-strip">
        <h1>
          HR contacts.{' '}
          <span className="headline-muted">
            Recruiters and hiring contacts across your applications.
          </span>
        </h1>
        <button
          type="button"
          className="btn btn-stripe"
          onClick={() => setAddOpen(true)}
        >
          + Add HR contact
        </button>
      </div>

      <div className="careers-split">
        <aside className="filter-rail" aria-label="HR contact filters">
          <search>
            <form
              className="rail-form"
              onSubmit={(event) => {
                event.preventDefault();
              }}
            >
              <div className="rail-section">
                <label className="rail-heading" htmlFor="hrs-search">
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
                    id="hrs-search"
                    name="q"
                    type="search"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="Search HR name, role, email, or phone"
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
                <label className="sr-only-label" htmlFor="hrs-company-filter">
                  Company
                </label>
                <select
                  id="hrs-company-filter"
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
                <button
                  type="button"
                  className="btn-link reset-link"
                  onClick={() => {
                    setSearchQuery('');
                    setCompanyFilter('ALL');
                    setPage(1);
                  }}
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
                ? 'Loading contacts...'
                : formatPaginationSummary('contact', 'contacts', total, page, limit, totalPages)}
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
            tableId="hrs-table"
            captionId="hrs-table-caption"
            caption="HR contacts directory"
            columns={COLUMNS}
          >
            {!loading && items.length === 0 ? (
              <tr>
                <td colSpan={8} className="empty-cell">
                  No HR contacts match the current filters.
                </td>
              </tr>
            ) : (
              items.map((hr) => (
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
                  <td className="tabular-cell">{hr.applicationCount}</td>
                  <td>
                    <button
                      type="button"
                      className="btn-link"
                      aria-label={`View details for ${hr.fullName}`}
                      onClick={() => onNavigate(`/hrs/${hr.id}`)}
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
              ariaLabel="HR contacts pagination"
              page={page}
              totalPages={totalPages}
              total={total}
              loading={loading}
              onPageChange={setPage}
            />
          </div>
        </div>
      </div>

      <HrModal
        open={addOpen}
        companies={companies}
        onClose={() => setAddOpen(false)}
        onCreated={async () => {
          await Promise.all([onRefresh(), loadHrs()]);
        }}
        onNotify={onNotify}
      />
    </section>
  );
}
