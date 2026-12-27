import { useCallback, useEffect, useState } from 'react';
import {
  fetchResumesPage,
  setResumeArchived,
  type ResumeSortOption
} from '../api/resumesApi.js';
import { ConfirmDialog } from '../components/common/ConfirmDialog.js';
import { DataTable, type DataTableColumn } from '../components/common/DataTable.js';
import {
  PaginationBar,
  PerPageSelect,
  formatPaginationSummary
} from '../components/common/PaginationBar.js';
import { ResumeModal } from '../components/modals/ResumeModal.js';
import type { ResumeDto } from '../types/index.js';

interface ResumesPageProps {
  onRefresh: () => Promise<void>;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

const COLUMNS: DataTableColumn[] = [
  { key: 'title', label: 'Resume' },
  { key: 'version', label: 'Version' },
  { key: 'fileName', label: 'File Name' },
  { key: 'size', label: 'Size' },
  { key: 'apps', label: 'Apps' },
  { key: 'added', label: 'Added' },
  { key: 'action', label: 'Action' }
];

function formatResumeSize(bytes: number): string {
  if (bytes <= 0) {
    return 'Drive link';
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function formatMimeShort(mimeType: string): string {
  if (mimeType === 'application/pdf') {
    return 'PDF';
  }
  if (mimeType === 'application/msword') {
    return 'DOC';
  }
  if (
    mimeType ===
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return 'DOCX';
  }
  return mimeType;
}

export function ResumesPage({ onRefresh, onNotify }: ResumesPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<ResumeSortOption>('recent');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [items, setItems] = useState<ResumeDto[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<ResumeDto | null>(null);
  const [archiving, setArchiving] = useState(false);

  const loadResumes = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const res = await fetchResumesPage(
          {
            query: searchQuery,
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
            error instanceof Error ? error.message : 'Unable to load resumes.'
          );
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [searchQuery, sortBy, page, limit]
  );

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

  const handleConfirmArchive = async () => {
    if (!archiveTarget) {
      return;
    }
    setArchiving(true);
    try {
      await setResumeArchived(archiveTarget.id, true);
      await Promise.all([onRefresh(), loadResumes()]);
      onNotify(`Archived ${archiveTarget.title} (v${archiveTarget.version}).`);
      setArchiveTarget(null);
    } catch (error) {
      onNotify(
        error instanceof Error ? error.message : 'Unable to archive resume.',
        'error'
      );
    } finally {
      setArchiving(false);
    }
  };

  return (
    <section className="stripe-container">
      <div className="hero-strip">
        <h1>
          Resumes.{' '}
          <span className="headline-muted">
            Track Drive resume versions, linked applications, and archive older drafts.
          </span>
        </h1>
        <button
          type="button"
          className="btn btn-stripe"
          onClick={() => setModalOpen(true)}
        >
          + Add resume
        </button>
      </div>

      <div className="careers-split">
        <aside className="filter-rail" aria-label="Resume filters">
          <search>
            <form
              className="rail-form"
              onSubmit={(event) => {
                event.preventDefault();
              }}
            >
              <div className="rail-section">
                <label className="rail-heading" htmlFor="resumes-search">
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
                    id="resumes-search"
                    name="q"
                    type="search"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="Search title, filename, or v2"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>
              </div>

              <div className="rail-section">
                <label className="rail-heading" htmlFor="resumes-sort">
                  Sort by
                </label>
                <select
                  id="resumes-sort"
                  name="sort"
                  className="stripe-select"
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value as ResumeSortOption);
                    setPage(1);
                  }}
                >
                  <option value="recent">Sort: Most recent</option>
                  <option value="title">Sort: Title</option>
                  <option value="version">Sort: Highest version</option>
                  <option value="apps">Sort: Most used</option>
                </select>
                <button
                  type="button"
                  className="btn-link reset-link"
                  onClick={() => {
                    setSearchQuery('');
                    setSortBy('recent');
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
                ? 'Loading resumes...'
                : formatPaginationSummary('resume', 'resumes', total, page, limit, totalPages)}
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
            tableId="resumes-table"
            captionId="resumes-caption"
            caption="Tracked resume versions"
            columns={COLUMNS}
          >
            {!loading && items.length === 0 ? (
              <tr>
                <td colSpan={7} className="empty-cell">
                  No resumes match your search.
                </td>
              </tr>
            ) : (
              items.map((resume) => (
                <tr key={resume.id}>
                  <th scope="row">
                    <span className="company-cell">{resume.title}</span>
                    <span className="role-sub">{formatMimeShort(resume.mimeType)}</span>
                  </th>
                  <td>
                    <span className="version-tag">v{resume.version}</span>
                  </td>
                  <td>{resume.fileName}</td>
                  <td className="tabular-cell">{formatResumeSize(resume.fileSizeBytes)}</td>
                  <td className="tabular-cell">{resume.applicationCount}</td>
                  <td className="tabular-cell">{resume.createdAt.slice(0, 10)}</td>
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
                        className="btn-link btn-link-danger"
                        aria-label={`Archive ${resume.title} v${resume.version}`}
                        onClick={() => setArchiveTarget(resume)}
                      >
                        Archive
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </DataTable>

          <div className="table-pagination-wrap">
            <PaginationBar
              ariaLabel="Resumes pagination"
              page={page}
              totalPages={totalPages}
              total={total}
              loading={loading}
              onPageChange={setPage}
            />
          </div>
        </div>
      </div>

      <ResumeModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onCreated={async () => {
          await Promise.all([onRefresh(), loadResumes()]);
        }}
        onNotify={onNotify}
      />

      <ConfirmDialog
        open={archiveTarget !== null}
        title="Archive resume?"
        description={
          archiveTarget ? (
            <>
              Move <strong>{archiveTarget.title}</strong> (v{archiveTarget.version} •{' '}
              {archiveTarget.fileName}) to Archive? Existing job applications keep their Drive link
              and version history.
            </>
          ) : (
            ''
          )
        }
        confirmLabel="Archive resume"
        busyLabel="Archiving..."
        busy={archiving}
        onCancel={() => setArchiveTarget(null)}
        onConfirm={handleConfirmArchive}
      />
    </section>
  );
}
