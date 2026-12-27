import { Fragment, useCallback, useEffect, useId, useState } from 'react';
import {
  deleteUsefulLink,
  fetchUsefulLinks,
  updateUsefulLink
} from '../api/usefulLinksApi.js';
import { ActionMenu, type ActionMenuItem } from '../components/common/ActionMenu.js';
import { ConfirmDialog } from '../components/common/ConfirmDialog.js';
import { DataTable, type DataTableColumn } from '../components/common/DataTable.js';
import { PaginationBar } from '../components/common/PaginationBar.js';
import { UsefulLinkModal } from '../components/modals/UsefulLinkModal.js';
import type { UsefulLinkDto, UsefulLinkReadFilter, UsefulLinkSort } from '../types/index.js';

interface UsefulLinksPageProps {
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

const TABLE_COLUMNS: DataTableColumn[] = [
  { key: 'title', label: 'Title' },
  { key: 'url', label: 'URL' },
  { key: 'status', label: 'Status' },
  { key: 'added', label: 'Added' },
  { key: 'action', label: 'Action' }
];

function MenuIconCheck() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function MenuIconUndo() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 7v6h6" />
      <path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" />
    </svg>
  );
}

function MenuIconExternal() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
      <polyline points="15 3 21 3 21 9" />
      <line x1="10" y1="14" x2="21" y2="3" />
    </svg>
  );
}

function MenuIconPlus() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

function MenuIconEdit() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

function MenuIconTrash() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
      <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
    </svg>
  );
}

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
  const [readFilter, setReadFilter] = useState<UsefulLinkReadFilter>('ALL');
  const [sortBy, setSortBy] = useState<UsefulLinkSort>('recent');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [items, setItems] = useState<UsefulLinkDto[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [updatingReadId, setUpdatingReadId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingLink, setEditingLink] = useState<UsefulLinkDto | null>(null);
  const [parentLink, setParentLink] = useState<UsefulLinkDto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UsefulLinkDto | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [expandedParentIds, setExpandedParentIds] = useState<Record<string, boolean>>({});

  const searchInputId = useId();
  const readSelectId = useId();
  const sortSelectId = useId();
  const perPageSelectId = useId();

  const loadLinks = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const res = await fetchUsefulLinks(
          { query: searchQuery, readStatus: readFilter, sort: sortBy, page, limit },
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
    [searchQuery, readFilter, sortBy, page, limit]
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
    setReadFilter('ALL');
    setSortBy('recent');
    setPage(1);
  };

  const toggleSubLinks = (parentId: string) => {
    setExpandedParentIds((prev) => ({
      ...prev,
      [parentId]: !prev[parentId]
    }));
  };

  const handleToggleRead = async (target: UsefulLinkDto) => {
    const nextIsRead = !target.isRead;
    setUpdatingReadId(target.id);
    try {
      const updated = await updateUsefulLink(target.id, { isRead: nextIsRead });
      if (readFilter !== 'ALL' && target.parentId === null) {
        await loadLinks();
      } else {
        setItems((prev) =>
          prev.map((item) => {
            if (item.id === updated.id) {
              return updated;
            }
            if (item.subLinks.some((sub) => sub.id === updated.id)) {
              return {
                ...item,
                subLinks: item.subLinks.map((sub) =>
                  sub.id === updated.id ? { ...updated, subLinks: [] } : sub
                )
              };
            }
            return item;
          })
        );
      }
      onNotify(
        nextIsRead
          ? `Marked "${target.title}" as read.`
          : `Marked "${target.title}" as unread.`
      );
    } catch (error) {
      onNotify(
        error instanceof Error ? error.message : 'Unable to update read status.',
        'error'
      );
    } finally {
      setUpdatingReadId(null);
    }
  };

  const buildRowActions = (
    target: UsefulLinkDto,
    parentForEdit: UsefulLinkDto | null
  ): ActionMenuItem[] => {
    const safeHref = toSafeHttpUrl(target.url);
    const actions: ActionMenuItem[] = [
      {
        key: 'toggle-read',
        label: target.isRead ? 'Mark as unread' : 'Mark as read',
        ariaLabel: target.isRead
          ? `Mark ${target.title} as unread`
          : `Mark ${target.title} as read`,
        icon: target.isRead ? <MenuIconUndo /> : <MenuIconCheck />,
        disabled: updatingReadId === target.id,
        onSelect: () => void handleToggleRead(target)
      },
      {
        key: 'open',
        label: 'Open link',
        ariaLabel: `Open ${target.title}`,
        icon: <MenuIconExternal />,
        href: safeHref,
        target: '_blank',
        rel: 'noopener noreferrer'
      }
    ];

    if (target.parentId === null) {
      actions.push({
        key: 'add-sublink',
        label: 'Add sub-link',
        ariaLabel: `Add sub-link under ${target.title}`,
        icon: <MenuIconPlus />,
        onSelect: () => {
          setEditingLink(null);
          setParentLink(target);
          setModalOpen(true);
        }
      });
    }

    actions.push(
      {
        key: 'edit',
        label: 'Edit',
        ariaLabel: `Edit ${target.title}`,
        icon: <MenuIconEdit />,
        onSelect: () => {
          setParentLink(parentForEdit);
          setEditingLink(target);
          setModalOpen(true);
        }
      },
      {
        key: 'delete',
        label: 'Delete',
        ariaLabel: `Delete ${target.title}`,
        icon: <MenuIconTrash />,
        tone: 'danger',
        dividerBefore: true,
        onSelect: () => setDeleteTarget(target)
      }
    );

    return actions;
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

  const hasActiveFilters =
    searchQuery.trim().length > 0 || readFilter !== 'ALL' || sortBy !== 'recent';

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
                <label className="rail-heading" htmlFor={readSelectId}>
                  Read status
                </label>
                <select
                  id={readSelectId}
                  name="readStatus"
                  className="stripe-select"
                  value={readFilter}
                  onChange={(event) => {
                    setReadFilter(event.target.value as UsefulLinkReadFilter);
                    setPage(1);
                  }}
                >
                  <option value="ALL">All links</option>
                  <option value="UNREAD">Unread</option>
                  <option value="READ">Read</option>
                </select>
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
                <td colSpan={5} className="empty-cell">
                  {loading
                    ? 'Loading useful links...'
                    : hasActiveFilters
                      ? 'No links match your current filters.'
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
                    <tr className={`ul-row${link.isRead ? ' is-read' : ''}`}>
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
                      <td>
                        <span
                          className={`hn-digest-pill ${
                            link.isRead ? 'is-read' : 'is-unread'
                          }`}
                        >
                          {link.isRead ? 'Read' : 'Unread'}
                        </span>
                      </td>
                      <td className="tabular-cell">{link.createdAt.slice(0, 10)}</td>
                      <td>
                        <div className="action-cell-group ul-action-group">
                          <ActionMenu
                            label="Options"
                            triggerAriaLabel={`Options for ${link.title}`}
                            items={buildRowActions(link, null)}
                          />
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
                            <tr
                              key={subLink.id}
                              className={`ul-sublink-row${subLink.isRead ? ' is-read' : ''}`}
                            >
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
                              <td>
                                <span
                                  className={`hn-digest-pill ${
                                    subLink.isRead ? 'is-read' : 'is-unread'
                                  }`}
                                >
                                  {subLink.isRead ? 'Read' : 'Unread'}
                                </span>
                              </td>
                              <td className="tabular-cell">{subLink.createdAt.slice(0, 10)}</td>
                              <td>
                                <div className="action-cell-group ul-action-group">
                                  <ActionMenu
                                    label="Options"
                                    triggerAriaLabel={`Options for ${subLink.title}`}
                                    items={buildRowActions(subLink, link)}
                                  />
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
