import { useCallback, useEffect, useId, useState } from 'react';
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
import {
  PaginationBar,
  PerPageSelect,
  formatPaginationSummary
} from '../components/common/PaginationBar.js';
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
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewScope, setPreviewScope] = useState<'new' | 'frontPage'>('new');
  const [preview, setPreview] = useState<HackerNewsEmailPreviewDto | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  const searchInputId = useId();
  const digestSelectId = useId();
  const sortSelectId = useId();

  const loadFeed = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const data = await fetchHackerNewsFeed(
          {
            query: searchQuery,
            digest: digestFilter,
            sort: sortBy,
            page,
            limit
          },
          signal
        );
        setStories(data.stories);
        setStatus(data.status);
        const nextTotal = data.total ?? data.stories.length;
        const nextTotalPages = data.totalPages ?? Math.max(1, Math.ceil(nextTotal / limit));
        setTotal(nextTotal);
        setTotalPages(nextTotalPages);
        if (data.page !== undefined && data.page !== page) {
          setPage(data.page);
        }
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
    },
    [searchQuery, digestFilter, sortBy, page, limit]
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void loadFeed(controller.signal);
    }, 120);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadFeed]);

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
      setStatus(result.status);
      if (page === 1) {
        await loadFeed();
      } else {
        setPage(1);
      }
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
      if (digestFilter === 'UNREAD' || digestFilter === 'READ') {
        await loadFeed();
      }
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
      setStatus(result.status);
      await loadFeed();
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
              disabled={(status?.totalTracked ?? 0) === 0}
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
                : `${formatPaginationSummary('story', 'stories', total, page, limit, totalPages)}${
                    hasActiveFilters && status ? ` (of ${status.totalTracked})` : ''
                  }${status ? ` · ${status.unreadCount} unread` : ''}`}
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

          <DataTable
            tableId="hacker-news-table"
            captionId="hacker-news-caption"
            caption="Newest Hacker News submissions and email digest status"
            columns={TABLE_COLUMNS}
          >
            {stories.length === 0 ? (
              <tr>
                <td colSpan={6} className="empty-cell">
                  {loading
                    ? 'Loading Hacker News newest stories...'
                    : (status?.totalTracked ?? 0) === 0
                      ? 'No stories synced yet. Click "Refresh" to fetch the newest Hacker News submissions.'
                      : 'No stories match your current filters.'}
                </td>
              </tr>
            ) : (
              stories.map((story) => {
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
              page={page}
              totalPages={totalPages}
              total={total}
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
                All newest ({status?.totalTracked ?? 0})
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
