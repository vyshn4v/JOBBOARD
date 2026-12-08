import { useMemo, useState } from 'react';
import { DataTable, type DataTableColumn } from '../components/common/DataTable.js';
import { CompanyModal } from '../components/modals/CompanyModal.js';
import type { CompanyDto } from '../types/index.js';

interface CompaniesPageProps {
  companies: CompanyDto[];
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
  companies,
  onNavigate,
  onRefresh,
  onNotify
}: CompaniesPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [addCompanyOpen, setAddCompanyOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return companies;
    }
    return companies.filter((company) =>
      [
        company.name,
        company.industry ?? '',
        company.location ?? '',
        ...company.websites.map((w) => w.url)
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [companies, searchQuery]);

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
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
              </div>
            </form>
          </search>
        </aside>

        <div className="rail-content">
          <div className="table-meta-bar">
            <span className="count-text">
              {filtered.length} {filtered.length === 1 ? 'company' : 'companies'}
            </span>
          </div>

          <DataTable
            tableId="companies-table"
            captionId="companies-table-caption"
            caption="Companies and linked websites"
            columns={COLUMNS}
          >
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="empty-cell">
                  No companies found.
                </td>
              </tr>
            ) : (
              filtered.map((company) => (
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
        </div>
      </div>

      <CompanyModal
        open={addCompanyOpen}
        onClose={() => setAddCompanyOpen(false)}
        onCreated={async () => {
          await onRefresh();
        }}
        onNotify={onNotify}
      />
    </section>
  );
}
