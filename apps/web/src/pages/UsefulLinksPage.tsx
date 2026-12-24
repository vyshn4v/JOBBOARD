import { Fragment, useCallback, useEffect, useId, useState } from 'react';
import { deleteUsefulLink, fetchUsefulLinks } from '../api/usefulLinksApi.js';
import { ConfirmDialog } from '../components/common/ConfirmDialog.js';
import { DataTable, type DataTableColumn } from '../components/common/DataTable.js';
import { PaginationBar } from '../components/common/PaginationBar.js';
import { UsefulLinkModal } from '../components/modals/UsefulLinkModal.js';
import type { UsefulLinkDto, UsefulLinkSort } from '../types/index.js';

interface UsefulLinksPageProps {
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

const TABLE_COLUMNS: DataTableColumn[] = [
  { key: 'title', label: 'Title' },
  { key: 'url', label: 'URL' },
  { key: 'added', label: 'Added' },
  { key: 'action', label: 'Action' }
];

function extractHostname(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname;
  } catch {
    return rawUrl;
  }
}

function toSafeHttpUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : '#';
  } catch {
    return '#';
  }
}

export function UsefulLinksPage({ onNotify }: UsefulLinksPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<UsefulLinkSort>('recent');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [items, setItems] = useState<UsefulLinkDto[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingLink, setEditingLink] = useState<UsefulLinkDto | null>(null);
  const [parentLink, setParentLink] = useState<UsefulLinkDto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UsefulLinkDto | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [expandedParentIds, setExpandedParentIds] = useState<Record<string, boolean>>({});

  const searchInputId = useId();
  const sortSelectId = useId();
  const perPageSelectId = useId();

  const loadLinks = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const res = await fetchUsefulLinks(
          { query: searchQuery, sort: sortBy, page, limit },
          signal
        );
        setItems(res.items);
        setTotal(res.total);
        setTotalPages(res.totalPages);
        if (res.page !== page) {
          setPage(res.page);
        }
      } catch (error) {
        if ((error as Error).name !== 'AbortError') {
          setErrorMessage(
            error instanceof Error ? error.message : 'Unable to load useful links.'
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
      void loadLinks(controller.signal);
    }, 120);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadLinks]);

  const resetFilters = () => {
    setSearchQuery('');
    setSortBy('recent');
    setPage(1);
  };

  const toggleSubLinks = (parentId: string) => {
    setExpandedParentIds((prev) => ({
      ...prev,
      [parentId]: !prev[parentId]
    }));
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) {
      return;
    }
    setDeleting(true);
    try {
      await deleteUsefulLink(deleteTarget.id);
      onNotify(`Deleted "${deleteTarget.title}".`);
      setDeleteTarget(null);
      await loadLinks();
    } catch (error) {
      onNotify(
        error instanceof Error ? error.message : 'Unable to delete link.',
        'error'
      );
    } finally {
      setDeleting(false);
    }
  };

  const hasActiveFilters = searchQuery.trim().length > 0 || sortBy !== 'recent';

  return (
    <section className="stripe-container">
      <h1 className="visually-hidden">Useful Links</h1>
      <div className="careers-split">
        <aside className="filter-rail" aria-label="Useful links filters">
          <search>
            <form
              className="rail-form"
              onSubmit={(event) => {
                event.preventDefault();
              }}
            >
              <div className="rail-section">
                <label className="rail-heading" htmlFor={searchInputId}>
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
                    id={searchInputId}
                    name="q"
                    type="search"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="Title or URL"
                    value={searchQuery}
                    onChange={(event) => {
                      setSearchQuery(event.target.value);
                      setPage(1);
                    }}
                  />
                </div>
              </div>

              <div className="rail-section">
                <label className="rail-heading" htmlFor={sortSelectId}>
                  Sort by
                </label>
                <select
                  id={sortSelectId}
                  name="sort"
                  className="stripe-select"
                  value={sortBy}
                  onChange={(event) => {
                    setSortBy(event.target.value as UsefulLinkSort);
                    setPage(1);
                  }}
                >
                  <option value="recent">Sort: Newest added</option>
                  <option value="oldest">Sort: Oldest added</option>
                  <option value="title">Sort: Title A–Z</option>
                </select>

                <button
                  type="button"
                  className="btn-link reset-link"
                  onClick={resetFilters}
                >
                  Reset filters
                </button>
              </div>
            </form>
          </search>

          <div className="rail-section hn-rail-actions" role="group" aria-label="Useful links actions">
            <button
              type="button"
              className="btn btn-stripe btn-sm btn-block"
              onClick={() => {
                setEditingLink(null);
                setParentLink(null);
                setModalOpen(true);
              }}
            >
              + Add link
            </button>
          </div>
        </aside>

        <div className="rail-content">
          {errorMessage ? (
            <div className="alert-error hn-error-banner" role="alert">
              {errorMessage}
            </div>
          ) : null}

          <div className="table-meta-bar lc-meta-wrap">
            <span className="count-text">
              {loading
                ? 'Loading links...'
                : `${total} ${total === 1 ? 'link' : 'links'}${
                    hasActiveFilters ? ' matching' : ''
                  }`}
            </span>
            <div className="lc-per-page">
              <label htmlFor={perPageSelectId} className="count-text">
                Per page
              </label>
              <select
                id={perPageSelectId}
                className="lc-inline-select"
                value={limit}
                onChange={(event) => {
                  setLimit(Number(event.target.value));
                  setPage(1);
                }}
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>
            </div>
          </div>

          <DataTable
            tableId="useful-links-table"
            captionId="useful-links-caption"
            caption="Saved useful documentation and reference links"
            columns={TABLE_COLUMNS}
          >
            {items.length === 0 ? (
              <tr>
                <td colSpan={4} className="empty-cell">
                  {loading
                    ? 'Loading useful links...'
                    : hasActiveFilters
                      ? 'No links match your search.'
                      : 'No useful links saved yet. Click "+ Add link" to save a URL and title.'}
                </td>
              </tr>
            ) : (
              items.map((link) => {
                const safeHref = toSafeHttpUrl(link.url);
                const hasSubLinks = link.subLinks.length > 0;
                const isExpanded = Boolean(expandedParentIds[link.id]);
                return (
                  <Fragment key={link.id}>
                    <tr>
                      <th scope="row">
                        <a
                          href={safeHref}
                          className="hn-story-link"
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {link.title}
                        </a>
                        <span className="role-sub">
                          {extractHostname(link.url)}
                          {hasSubLinks
                            ? ` · ${link.subLinks.length} ${
                                link.subLinks.length === 1 ? 'sub-link' : 'sub-links'
                              }`
                            : ''}
                        </span>
                      </th>
                      <td>
                        <a
                          href={safeHref}
                          className="stripe-link slate-link"
                          target="_blank"
                          rel="noopener noreferrer"
                          title={link.url}
                          aria-label={`Open URL for ${link.title}`}
                        >
                          {link.url}
                        </a>
                      </td>
                      <td className="tabular-cell">{link.createdAt.slice(0, 10)}</td>
                      <td>
                        <div className="action-cell-group ul-action-group">
                          <a
                            className="btn btn-outline btn-sm"
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open ${link.title}`}
                          >
                            Open
                          </a>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            aria-label={`Add sub-link under ${link.title}`}
                            onClick={() => {
                              setEditingLink(null);
                              setParentLink(link);
                              setModalOpen(true);
                            }}
                          >
                            + Sub-link
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            aria-label={`Edit ${link.title}`}
                            onClick={() => {
                              setParentLink(null);
                              setEditingLink(link);
                              setModalOpen(true);
                            }}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            aria-label={`Delete ${link.title}`}
                            onClick={() => setDeleteTarget(link)}
                          >
                            Delete
                          </button>
                          {hasSubLinks ? (
                            <button
                              type="button"
                              className={`ul-toggle-btn ${isExpanded ? '' : 'is-collapsed'}`}
                              aria-expanded={isExpanded}
                              aria-label={
                                isExpanded
                                  ? `Hide sub-links for ${link.title}`
                                  : `Show sub-links for ${link.title}`
                              }
                              title={isExpanded ? 'Hide sub-links' : 'Show sub-links'}
                              onClick={() => toggleSubLinks(link.id)}
                            >
                              <svg
                                className="ul-chevron"
                                width="14"
                                height="14"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                              >
                                <polyline points="18 15 12 9 6 15" />
                              </svg>
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                    {isExpanded
                      ? link.subLinks.map((subLink) => {
                      const subSafeHref = toSafeHttpUrl(subLink.url);
                      return (
                        <tr key={subLink.id} className="ul-sublink-row">
                          <th scope="row" className="ul-sublink-title-cell">
                            <span className="ul-sublink-branch" aria-hidden="true">
                              ↳
                            </span>
                            <span className="ul-sublink-text">
                              <a
                                href={subSafeHref}
                                className="hn-story-link"
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                {subLink.title}
                              </a>
                              <span className="role-sub">
                                Sub-link · {extractHostname(subLink.url)}
                              </span>
                            </span>
                          </th>
                          <td>
                            <a
                              href={subSafeHref}
                              className="stripe-link slate-link"
                              target="_blank"
                              rel="noopener noreferrer"
                              title={subLink.url}
                              aria-label={`Open URL for ${subLink.title}`}
                            >
                              {subLink.url}
                            </a>
                          </td>
                          <td className="tabular-cell">{subLink.createdAt.slice(0, 10)}</td>
                          <td>
                            <div className="action-cell-group ul-action-group">
                              <a
                                className="btn btn-outline btn-sm"
                                href={subSafeHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`Open ${subLink.title}`}
                              >
                                Open
                              </a>
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                aria-label={`Edit ${subLink.title}`}
                                onClick={() => {
                                  setParentLink(link);
                                  setEditingLink(subLink);
                                  setModalOpen(true);
                                }}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                aria-label={`Delete ${subLink.title}`}
                                onClick={() => setDeleteTarget(subLink)}
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                      : null}
                  </Fragment>
                );
              })
            )}
          </DataTable>

          <div className="table-pagination-wrap">
            <PaginationBar
              ariaLabel="Useful links pagination"
              page={page}
              totalPages={totalPages}
              total={total}
              loading={loading}
              onPageChange={setPage}
            />
          </div>
        </div>
      </div>

      <UsefulLinkModal
        open={modalOpen}
        editingLink={editingLink}
        parentLink={parentLink}
        onClose={() => {
          setModalOpen(false);
          setEditingLink(null);
          setParentLink(null);
        }}
        onSaved={() => {
          if (parentLink && !editingLink) {
            setExpandedParentIds((prev) => ({
              ...prev,
              [parentLink.id]: true
            }));
          }
          void loadLinks();
        }}
        onNotify={onNotify}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title={deleteTarget?.parentId ? 'Delete sub-link?' : 'Delete useful link?'}
        description={
          deleteTarget
            ? deleteTarget.subLinks.length > 0
              ? `Remove "${deleteTarget.title}" and its ${deleteTarget.subLinks.length} ${
                  deleteTarget.subLinks.length === 1 ? 'sub-link' : 'sub-links'
                }?`
              : `Remove "${deleteTarget.title}" from your Useful Links list?`
            : ''
        }
        confirmLabel="Delete"
        busyLabel="Deleting..."
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </section>
  );
}
