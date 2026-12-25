import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import {
  fetchHackerNewsEmailPreview,
  fetchHackerNewsFeed,
  markHackerNewsRead,
  markHackerNewsUnread,
  sendHackerNewsDigest,
  syncHackerNewsFeed
} from '../api/hackerNewsApi.js';
import { DataTable, type DataTableColumn } from '../components/common/DataTable.js';
import { ModalDialog } from '../components/common/ModalDialog.js';
import { PaginationBar } from '../components/common/PaginationBar.js';
import type {
  HackerNewsDigestStatusDto,
  HackerNewsEmailPreviewDto,
  HackerNewsStoryDto
} from '../types/index.js';

interface HackerNewsPageProps {
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

type DigestFilter = 'ALL' | 'UNREAD' | 'READ' | 'NEW' | 'EMAILED';
type SortOption = 'rank' | 'points' | 'comments';

const HN_BASE_URL = 'https://news.ycombinator.com';
const HN_NEWEST_URL = `${HN_BASE_URL}/newest`;

const TABLE_COLUMNS: DataTableColumn[] = [
  { key: 'story', label: 'Story' },
  { key: 'points', label: 'Points' },
  { key: 'comments', label: 'Comments' },
  { key: 'age', label: 'Age' },
  { key: 'digest', label: 'Digest' },
  { key: 'action', label: 'Action' }
];

function toSafeHttpUrl(rawUrl: string, fallback: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return fallback;
  } catch {
    return fallback;
  }
}

function formatCommentsLabel(count: number | null): string | null {
  if (count === null) {
    return null;
  }
  if (count === 0) {
    return 'discuss';
  }
  return count === 1 ? '1 comment' : `${count} comments`;
}

export function HackerNewsPage({ onNotify }: HackerNewsPageProps) {
  const [stories, setStories] = useState<HackerNewsStoryDto[]>([]);
  const [status, setStatus] = useState<HackerNewsDigestStatusDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [sending, setSending] = useState(false);
  const [updatingReadId, setUpdatingReadId] = useState<string | null>(null);
  const [markingAllRead, setMarkingAllRead] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [digestFilter, setDigestFilter] = useState<DigestFilter>('ALL');
  const [sortBy, setSortBy] = useState<SortOption>('rank');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewScope, setPreviewScope] = useState<'new' | 'frontPage'>('new');
  const [preview, setPreview] = useState<HackerNewsEmailPreviewDto | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  const searchInputId = useId();
  const digestSelectId = useId();
  const sortSelectId = useId();
  const perPageSelectId = useId();

  const loadFeed = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const data = await fetchHackerNewsFeed(signal);
      setStories(data.stories);
      setStatus(data.status);
    } catch (error) {
      if ((error as Error).name !== 'AbortError') {
        setErrorMessage(
          error instanceof Error ? error.message : 'Unable to load Hacker News.'
        );
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadFeed(controller.signal);
    return () => controller.abort();
  }, [loadFeed]);

  const visibleStories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = stories.filter((story) => {
      if (digestFilter === 'UNREAD' && story.isRead) {
        return false;
      }
      if (digestFilter === 'READ' && !story.isRead) {
        return false;
      }
      if (digestFilter === 'NEW' && !story.isNew) {
        return false;
      }
      if (digestFilter === 'EMAILED' && story.isNew) {
        return false;
      }
      if (q.length === 0) {
        return true;
      }
      const haystack = [story.title, story.domain ?? '', story.author ?? '']
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });

    if (sortBy === 'rank') {
      return filtered;
    }

    return [...filtered].sort((a, b) => {
      if (sortBy === 'points') {
        return (b.points ?? -1) - (a.points ?? -1) || a.rank - b.rank;
      }
      return (b.commentsCount ?? -1) - (a.commentsCount ?? -1) || a.rank - b.rank;
    });
  }, [stories, searchQuery, digestFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(visibleStories.length / limit));
  const currentPage = Math.min(page, totalPages);
  const paginatedStories = useMemo(() => {
    const start = (currentPage - 1) * limit;
    return visibleStories.slice(start, start + limit);
  }, [visibleStories, currentPage, limit]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 || digestFilter !== 'ALL' || sortBy !== 'rank';

  const resetFilters = () => {
    setSearchQuery('');
    setDigestFilter('ALL');
    setSortBy('rank');
    setPage(1);
  };

  const handleSync = async () => {
    setSyncing(true);
    setErrorMessage(null);
    try {
      const result = await syncHackerNewsFeed();
      setStories(result.stories);
      setStatus(result.status);
      onNotify(
        `Synced ${result.fetchedCount} newest stories (${result.newCount} new for email).`
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to refresh Hacker News.';
      setErrorMessage(message);
      onNotify(message, 'error');
    } finally {
      setSyncing(false);
    }
  };

  const loadPreview = useCallback(
    async (scope: 'new' | 'frontPage') => {
      setLoadingPreview(true);
      try {
        const data = await fetchHackerNewsEmailPreview(scope);
        setPreview(data);
      } catch (error) {
        onNotify(
          error instanceof Error ? error.message : 'Unable to build email preview.',
          'error'
        );
      } finally {
        setLoadingPreview(false);
      }
    },
    [onNotify]
  );

  const handleOpenPreview = () => {
    const initialScope = (status?.newCount ?? 0) > 0 ? 'new' : 'frontPage';
    setPreviewScope(initialScope);
    setPreviewOpen(true);
    void loadPreview(initialScope);
  };

  const handleSwitchPreviewScope = (scope: 'new' | 'frontPage') => {
    setPreviewScope(scope);
    void loadPreview(scope);
  };

  const handleSendDigest = async (force: boolean) => {
    setSending(true);
    setErrorMessage(null);
    try {
      const result = await sendHackerNewsDigest({ force });
      setStatus(result.status);
      if (result.sent) {
        onNotify(
          `Sent ${result.sentCount} ${result.sentCount === 1 ? 'story' : 'stories'} to ${result.recipientEmail}.`
        );
        await loadFeed();
      } else if (result.reason === 'no_new_stories') {
        onNotify('No new Hacker News stories to email right now.');
      } else {
        onNotify('SMTP credentials are not configured in .env yet.', 'error');
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to send Hacker News digest.';
      setErrorMessage(message);
      onNotify(message, 'error');
    } finally {
      setSending(false);
    }
  };

  const applyReadStateLocally = useCallback((hnId: string, readAt: string | null) => {
    setStories((prev) =>
      prev.map((item) =>
        item.hnId === hnId
          ? { ...item, isRead: readAt !== null, readAt }
          : item
      )
    );
  }, []);

  const handleOpenStory = useCallback(
    (story: HackerNewsStoryDto) => {
      if (story.isRead) {
        return;
      }
      const previousReadAt = story.readAt;
      const nowIso = new Date().toISOString();
      applyReadStateLocally(story.hnId, nowIso);
      void markHackerNewsRead({ hnIds: [story.hnId] })
        .then((result) => {
          setStatus(result.status);
        })
        .catch(() => {
          applyReadStateLocally(story.hnId, previousReadAt);
        });
    },
    [applyReadStateLocally]
  );

  const handleToggleRead = async (story: HackerNewsStoryDto) => {
    setUpdatingReadId(story.hnId);
    const previousReadAt = story.readAt;
    const optimisticReadAt = story.isRead ? null : new Date().toISOString();
    applyReadStateLocally(story.hnId, optimisticReadAt);
    try {
      const result = story.isRead
        ? await markHackerNewsUnread(story.hnId)
        : await markHackerNewsRead({ hnIds: [story.hnId] });
      setStatus(result.status);
    } catch (error) {
      applyReadStateLocally(story.hnId, previousReadAt);
      onNotify(
        error instanceof Error ? error.message : 'Unable to update read status.',
        'error'
      );
    } finally {
      setUpdatingReadId(null);
    }
  };

  const handleMarkAllRead = async () => {
    setMarkingAllRead(true);
    try {
      const result = await markHackerNewsRead({ markAll: true });
      const nowIso = new Date().toISOString();
      setStories((prev) =>
        prev.map((item) =>
          item.isRead ? item : { ...item, isRead: true, readAt: nowIso }
        )
      );
      setStatus(result.status);
      onNotify(
        result.updatedCount === 0
          ? 'All stories are already marked read.'
          : `Marked ${result.updatedCount} ${result.updatedCount === 1 ? 'story' : 'stories'} read.`
      );
    } catch (error) {
      onNotify(
        error instanceof Error ? error.message : 'Unable to mark all stories read.',
        'error'
      );
    } finally {
      setMarkingAllRead(false);
    }
  };

  return (
    <section className="stripe-container">
      <h1 className="visually-hidden">Hacker News</h1>
      <div className="careers-split">
        <aside className="filter-rail" aria-label="Hacker News filters">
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
                    placeholder="Title, domain, author"
                    value={searchQuery}
                    onChange={(event) => {
                      setSearchQuery(event.target.value);
                      setPage(1);
                    }}
                  />
                </div>
              </div>

              <div className="rail-section">
                <label className="rail-heading" htmlFor={digestSelectId}>
                  Digest status
                </label>
                <select
                  id={digestSelectId}
                  name="digest"
                  className="stripe-select"
                  value={digestFilter}
                  onChange={(event) => {
                    setDigestFilter(event.target.value as DigestFilter);
                    setPage(1);
                  }}
                >
                  <option value="ALL">All stories</option>
                  <option value="UNREAD">Unread</option>
                  <option value="READ">Read</option>
                  <option value="NEW">New (queued for email)</option>
                  <option value="EMAILED">Emailed</option>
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
                    setSortBy(event.target.value as SortOption);
                    setPage(1);
                  }}
                >
                  <option value="rank">Sort: Newest order</option>
                  <option value="points">Sort: Most points</option>
                  <option value="comments">Sort: Most comments</option>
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

          <div className="rail-section hn-rail-actions" role="group" aria-label="Hacker News actions">
            <button
              type="button"
              className="btn btn-stripe btn-sm btn-block"
              disabled={sending || syncing}
              onClick={() => void handleSendDigest(false)}
            >
              {sending ? 'Sending...' : 'Send new digest'}
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm btn-block"
              disabled={syncing || sending || markingAllRead}
              onClick={() => void handleSync()}
            >
              {syncing ? 'Refreshing...' : 'Refresh'}
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm btn-block"
              disabled={markingAllRead || syncing || sending || (status?.unreadCount ?? 0) === 0}
              onClick={() => void handleMarkAllRead()}
            >
              {markingAllRead ? 'Marking...' : 'Mark all read'}
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm btn-block"
              disabled={stories.length === 0}
              onClick={handleOpenPreview}
            >
              Preview email
            </button>
            <a
              className="btn btn-outline btn-sm btn-block"
              href={HN_NEWEST_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open HN Newest
            </a>
          </div>
        </aside>

        <div className="rail-content">
          {errorMessage ? (
            <div className="alert-error hn-error-banner" role="alert">
              {errorMessage}
            </div>
          ) : null}

          {status?.lastSyncError ? (
            <p className="alert-error hn-error-banner" role="alert">
              Last sync error: {status.lastSyncError}
            </p>
          ) : null}

          {status?.lastRunError ? (
            <p className="alert-error hn-error-banner" role="alert">
              Last digest error: {status.lastRunError}
            </p>
          ) : null}

          <div className="table-meta-bar lc-meta-wrap">
            <span className="count-text">
              {loading
                ? 'Loading stories...'
                : `${visibleStories.length} ${
                    visibleStories.length === 1 ? 'story' : 'stories'
                  }${hasActiveFilters ? ` (filtered from ${stories.length})` : ''}${
                    status ? ` · ${status.unreadCount} unread` : ''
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
            tableId="hacker-news-table"
            captionId="hacker-news-caption"
            caption="Newest Hacker News submissions and email digest status"
            columns={TABLE_COLUMNS}
          >
            {paginatedStories.length === 0 ? (
              <tr>
                <td colSpan={6} className="empty-cell">
                  {loading
                    ? 'Loading Hacker News newest stories...'
                    : stories.length === 0
                      ? 'No stories synced yet. Click "Refresh" to fetch the newest Hacker News submissions.'
                      : 'No stories match your current filters.'}
                </td>
              </tr>
            ) : (
              paginatedStories.map((story) => {
                const commentsUrl = toSafeHttpUrl(story.commentsUrl, HN_NEWEST_URL);
                const storyUrl = toSafeHttpUrl(story.url, commentsUrl);
                const commentsLabel = formatCommentsLabel(story.commentsCount);
                const subParts = [
                  story.domain,
                  story.author ? `by ${story.author}` : null
                ].filter((part): part is string => Boolean(part));

                return (
                  <tr
                    key={story.hnId}
                    className={`hn-story-row${story.isRead ? ' is-read' : ''}`}
                  >
                    <th scope="row">
                      <a
                        href={storyUrl}
                        className="hn-story-link"
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => handleOpenStory(story)}
                      >
                        {story.title}
                      </a>
                      <span className="role-sub">
                        <span className="hn-rank-prefix">#{story.rank}</span>
                        {subParts.length > 0 ? ` · ${subParts.join(' · ')}` : ''}
                      </span>
                    </th>
                    <td className="tabular-cell">
                      {story.points === null
                        ? '—'
                        : story.points === 1
                          ? '1 pt'
                          : `${story.points} pts`}
                    </td>
                    <td className="tabular-cell">
                      {commentsLabel ? (
                        <a
                          className="slate-link"
                          href={commentsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`${commentsLabel} on ${story.title}`}
                        >
                          {commentsLabel}
                        </a>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="tabular-cell">{story.ageText ?? '—'}</td>
                    <td>
                      <span className="hn-digest-pills">
                        <span
                          className={`hn-digest-pill ${
                            story.isRead ? 'is-read' : 'is-unread'
                          }`}
                        >
                          {story.isRead ? 'Read' : 'Unread'}
                        </span>
                        <span
                          className={`hn-digest-pill ${
                            story.isNew ? 'is-new' : 'is-emailed'
                          }`}
                        >
                          {story.isNew ? 'New' : 'Emailed'}
                        </span>
                      </span>
                    </td>
                    <td>
                      <div className="action-cell-group ul-action-group">
                        <a
                          className="btn btn-outline btn-sm"
                          href={storyUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Read ${story.title}`}
                          onClick={() => handleOpenStory(story)}
                        >
                          Read
                        </a>
                        <a
                          className="btn btn-outline btn-sm"
                          href={commentsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Discuss ${story.title} on Hacker News`}
                        >
                          HN
                        </a>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          disabled={updatingReadId === story.hnId}
                          aria-label={
                            story.isRead
                              ? `Mark ${story.title} unread`
                              : `Mark ${story.title} read`
                          }
                          onClick={() => void handleToggleRead(story)}
                        >
                          {story.isRead ? 'Unread' : 'Mark read'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </DataTable>

          <div className="table-pagination-wrap">
            <PaginationBar
              ariaLabel="Hacker News pagination"
              page={currentPage}
              totalPages={totalPages}
              total={visibleStories.length}
              loading={loading}
              onPageChange={setPage}
            />
          </div>
        </div>
      </div>

      <ModalDialog
        open={previewOpen}
        title="Daily Hacker News email preview"
        dialogClassName="hn-preview-dialog"
        onClose={() => setPreviewOpen(false)}
      >
        <div className="hn-preview-shell">
          <div className="hn-preview-meta">
            <div className="hn-preview-tabs" role="group" aria-label="Email preview scope">
              <button
                type="button"
                className={`btn btn-sm ${previewScope === 'new' ? 'btn-stripe' : 'btn-outline'}`}
                aria-pressed={previewScope === 'new'}
                onClick={() => handleSwitchPreviewScope('new')}
              >
                New stories ({status?.newCount ?? 0})
              </button>
              <button
                type="button"
                className={`btn btn-sm ${previewScope === 'frontPage' ? 'btn-stripe' : 'btn-outline'}`}
                aria-pressed={previewScope === 'frontPage'}
                onClick={() => handleSwitchPreviewScope('frontPage')}
              >
                All newest ({stories.length})
              </button>
            </div>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={sending || !status?.emailConfigured}
              onClick={() => void handleSendDigest(true)}
            >
              {sending ? 'Sending...' : 'Send test email'}
            </button>
          </div>
          {preview ? (
            <p className="hn-preview-subject">
              <strong>To:</strong> {preview.recipientEmail}
              {' · '}
              <strong>Subject:</strong> {preview.subject}
              {preview.remainingCount > 0
                ? ` · ${preview.remainingCount} more linked to JOBBOARD`
                : ''}
            </p>
          ) : null}
          {loadingPreview || !preview ? (
            <p className="loading-state">Rendering email preview...</p>
          ) : (
            <iframe
              title="Daily Hacker News email preview"
              sandbox=""
              srcDoc={preview.html}
              className="hn-preview-frame"
            />
          )}
        </div>
      </ModalDialog>
    </section>
  );
}
