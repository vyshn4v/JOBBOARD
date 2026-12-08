import { useMemo, useState } from 'react';
import { DataTable, type DataTableColumn } from '../components/common/DataTable.js';
import { HrModal } from '../components/modals/HrModal.js';
import type { CompanyDto, HrContactDto } from '../types/index.js';

interface HrContactsPageProps {
  companies: CompanyDto[];
  hrs: HrContactDto[];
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
  hrs,
  onNavigate,
  onRefresh,
  onNotify
}: HrContactsPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [companyFilter, setCompanyFilter] = useState('ALL');
  const [addOpen, setAddOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return hrs.filter((hr) => {
      if (companyFilter !== 'ALL' && hr.companyId !== companyFilter) {
        return false;
      }
      if (!q) {
        return true;
      }
      return [
        hr.fullName,
        hr.roleTitle ?? '',
        hr.email ?? '',
        hr.companyName ?? ''
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [hrs, searchQuery, companyFilter]);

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
                    placeholder="Search HR name, role, or email"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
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
                  onChange={(e) => setCompanyFilter(e.target.value)}
                >
                  <option value="ALL">Company: All</option>
                  {companies.map((company) => (
                    <option key={company.id} value={company.id}>
                      {company.name}
                    </option>
                  ))}
                </select>
              </div>
            </form>
          </search>
        </aside>

        <div className="rail-content">
          <div className="table-meta-bar">
            <span className="count-text">
              {filtered.length} {filtered.length === 1 ? 'contact' : 'contacts'}
            </span>
          </div>

          <DataTable
            tableId="hrs-table"
            captionId="hrs-table-caption"
            caption="HR contacts directory"
            columns={COLUMNS}
          >
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="empty-cell">
                  No HR contacts match the current filters.
                </td>
              </tr>
            ) : (
              filtered.map((hr) => (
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
        </div>
      </div>

      <HrModal
        open={addOpen}
        companies={companies}
        onClose={() => setAddOpen(false)}
        onCreated={async () => {
          await onRefresh();
        }}
        onNotify={onNotify}
      />
    </section>
  );
}
