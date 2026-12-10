import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import {
  LEETCODE_DIFFICULTIES,
  LEETCODE_TRACKS,
  type LeetCodeCatalogQuestionDto,
  type LeetCodeDifficulty,
  type LeetCodeSearchResponseDto,
  type LeetCodeTagOptionDto,
  type LeetCodeTrack
} from '../../types/index.js';
import { DataTable, type DataTableColumn } from '../common/DataTable.js';
import { SearchableCombobox, type ComboboxOption } from '../common/SearchableCombobox.js';
import {
  DifficultyBadge,
  LeetCodeStatusBadge,
  TrackBadge,
  formatDifficultyLabel,
  formatProblemUrl,
  formatSyncDateTime,
  formatUrgencyLabel
} from './leetcodeHelpers.js';

const SEARCH_COLUMNS: DataTableColumn[] = [
  { key: 'problem', label: 'Problem' },
  { key: 'track', label: 'Track' },
  { key: 'difficulty', label: 'Difficulty' },
  { key: 'acceptance', label: 'Acceptance' },
  { key: 'tags', label: 'Tags' },
  { key: 'action', label: 'Action' }
];

const PAGE_SIZE_OPTIONS = [25, 50, 100] as const;

export interface LeetCodeSearchFiltersState {
  query: string;
  track: LeetCodeTrack | 'ALL';
  difficulty: LeetCodeDifficulty | 'ALL';
  tag: string;
  page: number;
  limit: number;
}

interface LeetCodeSearchViewProps {
  response: LeetCodeSearchResponseDto | null;
  tagOptions: LeetCodeTagOptionDto[];
  tagsLoading: boolean;
  loading: boolean;
  syncing: boolean;
  errorMessage: string | null;
  busySlug: string | null;
  filters: LeetCodeSearchFiltersState;
  onFiltersChange: (next: LeetCodeSearchFiltersState) => void;
  onSync: (force: boolean) => void;
  onOpenImport: () => void;
  onNavigate: (path: string) => void;
  onAddToBoard: (item: LeetCodeCatalogQuestionDto) => void;
}

function buildPaginationItems(
  currentPage: number,
  totalPages: number
): Array<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const pages = new Set<number>([1, totalPages]);
  for (let candidate = currentPage - 1; candidate <= currentPage + 1; candidate += 1) {
    if (candidate >= 1 && candidate <= totalPages) {
      pages.add(candidate);
    }
  }
  if (currentPage <= 3) {
    pages.add(2);
    pages.add(3);
    pages.add(4);
  }
  if (currentPage >= totalPages - 2) {
    pages.add(totalPages - 1);
    pages.add(totalPages - 2);
    pages.add(totalPages - 3);
  }

  const sorted = Array.from(pages).sort((a, b) => a - b);
  const result: Array<number | 'ellipsis'> = [];
  for (const page of sorted) {
    const previous = result[result.length - 1];
    if (typeof previous === 'number' && page - previous > 1) {
      result.push('ellipsis');
    }
    result.push(page);
  }
  return result;
}

export function LeetCodeSearchView({
  response,
  tagOptions,
  tagsLoading,
  loading,
  syncing,
  errorMessage,
  busySlug,
  filters,
  onFiltersChange,
  onSync,
  onOpenImport,
  onNavigate,
  onAddToBoard
}: LeetCodeSearchViewProps) {
  const syncStatus = response?.syncStatus ?? null;
  const activeUnsolved = response?.activeUnsolvedQuestion ?? null;
  const items = response?.items ?? [];
  const total = response?.total ?? 0;
  const limit = response?.limit ?? filters.limit;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const currentPage = Math.min(filters.page, totalPages);
  const startItem = total === 0 ? 0 : (currentPage - 1) * limit + 1;
  const endItem = total === 0 ? 0 : Math.min(currentPage * limit, total);
  const pageItems = buildPaginationItems(currentPage, totalPages);

  const [jumpValue, setJumpValue] = useState(String(currentPage));
  const limitId = useId();
  const jumpId = useId();

  const comboboxOptions = useMemo<ComboboxOption[]>(
    () =>
      tagOptions.map((tag) => ({
        value: tag.slug,
        label: tag.name,
        hint: String(tag.questionCount)
      })),
    [tagOptions]
  );

  useEffect(() => {
    setJumpValue(String(currentPage));
  }, [currentPage]);

  const goToPage = (targetPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, targetPage));
    onFiltersChange({ ...filters, page: clamped });
  };

  const handleJumpSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = Number.parseInt(jumpValue, 10);
    if (Number.isFinite(parsed)) {
      goToPage(parsed);
    }
  };

  return (
    <div className="careers-split">
      <aside className="filter-rail" aria-label="Search LeetCode filters">
        <search>
          <form
            className="rail-form"
            onSubmit={(event) => {
              event.preventDefault();
            }}
          >
            <div className="rail-section">
              <label className="rail-heading" htmlFor="lc-catalog-query">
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
                  id="lc-catalog-query"
                  name="q"
                  type="search"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="Title, #id, or slug"
                  value={filters.query}
                  onChange={(event) =>
                    onFiltersChange({ ...filters, query: event.target.value, page: 1 })
                  }
                />
              </div>
            </div>

            <div className="rail-section">
              <label className="rail-heading" htmlFor="lc-catalog-track">
                Track
              </label>
              <select
                id="lc-catalog-track"
                className="stripe-select"
                value={filters.track}
                onChange={(event) =>
                  onFiltersChange({
                    ...filters,
                    track: event.target.value as LeetCodeTrack | 'ALL',
                    page: 1
                  })
                }
              >
                <option value="ALL">All tracks</option>
                {LEETCODE_TRACKS.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </div>

            <div className="rail-section">
              <label className="rail-heading" htmlFor="lc-catalog-difficulty">
                Difficulty
              </label>
              <select
                id="lc-catalog-difficulty"
                className="stripe-select"
                value={filters.difficulty}
                onChange={(event) =>
                  onFiltersChange({
                    ...filters,
                    difficulty: event.target.value as LeetCodeDifficulty | 'ALL',
                    page: 1
                  })
                }
              >
                <option value="ALL">All difficulties</option>
                {LEETCODE_DIFFICULTIES.map((value) => (
                  <option key={value} value={value}>
                    {formatDifficultyLabel(value)}
                  </option>
                ))}
              </select>
            </div>

            <div className="rail-section">
              <SearchableCombobox
                id="lc-catalog-tag"
                name="tag"
                label="Topic Tag"
                value={filters.tag}
                options={comboboxOptions}
                loading={tagsLoading}
                placeholder="e.g. Dynamic Programming"
                onInputChange={(nextValue) =>
                  onFiltersChange({ ...filters, tag: nextValue, page: 1 })
                }
                onOptionSelect={(option) =>
                  onFiltersChange({ ...filters, tag: option.value, page: 1 })
                }
              />

              <button
                type="button"
                className="btn-link reset-link"
                onClick={() =>
                  onFiltersChange({
                    query: '',
                    track: 'ALL',
                    difficulty: 'ALL',
                    tag: '',
                    page: 1,
                    limit: filters.limit
                  })
                }
              >
                Reset filters
              </button>
            </div>
          </form>
        </search>
      </aside>

      <div className="rail-content">
        {errorMessage ? (
          <div className="alert-error" role="alert">
            {errorMessage}
          </div>
        ) : null}

        <div className="lc-sync-panel">
          <div className="lc-sync-info">
            <span className="lc-sync-title">
              PostgreSQL Catalog Cache:{' '}
              <strong>
                {syncStatus ? syncStatus.catalogCount.toLocaleString() : '0'}
              </strong>{' '}
              questions
              {syncStatus && syncStatus.remoteTotal > 0
                ? ` (LeetCode remote: ${syncStatus.remoteTotal.toLocaleString()})`
                : ''}
            </span>
            <span className="lc-sync-meta">
              Last checked: {formatSyncDateTime(syncStatus?.lastCheckedAt ?? null)}
              {' · '}
              Last synced: {formatSyncDateTime(syncStatus?.lastSyncedAt ?? null)}
              {syncStatus?.isStale ? ' · Sync needed' : ' · Up to date'}
            </span>
          </div>
          <div className="action-cell-group">
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={syncing}
              onClick={onOpenImport}
            >
              Import Solved JSON
            </button>
            <button
              type="button"
              className="btn btn-stripe btn-sm"
              disabled={syncing}
              onClick={() => onSync(false)}
            >
              {syncing ? 'Syncing Full Catalog...' : 'Check for Updates & Sync'}
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={syncing}
              onClick={() => onSync(true)}
            >
              Force Refresh
            </button>
          </div>
        </div>

        {activeUnsolved ? (
          <div
            className={`lc-active-blocker lc-blocker-${activeUnsolved.urgency}`}
            role="status"
            aria-live="polite"
          >
            <div>
              <strong>Active question not solved:</strong>{' '}
              {activeUnsolved.frontendQuestionId
                ? `#${activeUnsolved.frontendQuestionId} · `
                : ''}
              {activeUnsolved.title} ({formatUrgencyLabel(activeUnsolved.urgency)} ·{' '}
              {activeUnsolved.assignedDate}). Mark it Solved before adding another question.
            </div>
            <div className="action-cell-group">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => onNavigate('/leetcode')}
              >
                Open Dashboard
              </button>
              <button
                type="button"
                className="btn btn-stripe btn-sm"
                onClick={() => onNavigate('/leetcode/board')}
              >
                Open LeetBoard
              </button>
            </div>
          </div>
        ) : null}

        <div className="table-meta-bar lc-meta-wrap">
          <span className="count-text">
            {loading
              ? 'Searching local catalog...'
              : total === 0
                ? '0 matching questions'
                : `Showing ${startItem.toLocaleString()}–${endItem.toLocaleString()} of ${total.toLocaleString()} questions · Page ${currentPage} of ${totalPages}`}
          </span>
          <div className="lc-per-page">
            <label htmlFor={limitId} className="count-text">
              Per page
            </label>
            <select
              id={limitId}
              className="lc-inline-select"
              value={filters.limit}
              disabled={loading}
              onChange={(event) =>
                onFiltersChange({
                  ...filters,
                  limit: Number.parseInt(event.target.value, 10),
                  page: 1
                })
              }
            >
              {PAGE_SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </div>
        </div>

        <DataTable
          tableId="leetcode-search-table"
          captionId="leetcode-search-caption"
          caption="LeetCode problem catalog stored in PostgreSQL"
          columns={SEARCH_COLUMNS}
        >
          {items.length === 0 ? (
            <tr>
              <td colSpan={6} className="empty-cell">
                {syncStatus && syncStatus.catalogCount === 0
                  ? 'Catalog is empty. Click "Check for Updates & Sync" to fetch all questions from LeetCode.'
                  : loading
                    ? 'Searching catalog...'
                    : 'No questions match your search criteria.'}
              </td>
            </tr>
          ) : (
            items.map((item) => {
              const isBusy = busySlug === item.titleSlug;
              return (
                <tr key={item.titleSlug}>
                  <th scope="row">
                    <a
                      className="company-cell lc-problem-link"
                      href={formatProblemUrl(item.titleSlug)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      #{item.frontendQuestionId} · {item.title}
                    </a>
                    {item.isPaidOnly ? <span className="role-sub">Premium</span> : null}
                  </th>
                  <td>
                    <TrackBadge track={item.track} />
                  </td>
                  <td>
                    <DifficultyBadge difficulty={item.difficulty} />
                  </td>
                  <td className="tabular-cell">
                    {item.acRate !== null ? `${item.acRate.toFixed(1)}%` : '—'}
                  </td>
                  <td>
                    <div className="lc-tag-list">
                      {item.topicTags.slice(0, 3).map((tag) => (
                        <button
                          key={tag.slug}
                          type="button"
                          className="lc-tag-chip"
                          aria-label={`Filter by tag ${tag.name}`}
                          onClick={() =>
                            onFiltersChange({ ...filters, tag: tag.slug, page: 1 })
                          }
                        >
                          {tag.name}
                        </button>
                      ))}
                    </div>
                  </td>
                  <td>
                    {!item.inLeetBoard ? (
                      <button
                        type="button"
                        className="btn btn-stripe btn-sm"
                        disabled={isBusy || Boolean(activeUnsolved)}
                        aria-label={`Add ${item.title} to LeetBoard`}
                        onClick={() => onAddToBoard(item)}
                      >
                        {isBusy ? 'Adding...' : '+ Add to LeetBoard'}
                      </button>
                    ) : (
                      <LeetCodeStatusBadge status={item.boardStatus ?? 'TODO'} />
                    )}
                  </td>
                </tr>
              );
            })
          )}
        </DataTable>

        {total > 0 ? (
          <nav className="lc-pagination-bar" aria-label="Search results pagination">
            <div className="lc-pagination-pages">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={currentPage <= 1 || loading}
                onClick={() => goToPage(1)}
              >
                First
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={currentPage <= 1 || loading}
                onClick={() => goToPage(currentPage - 1)}
              >
                Previous
              </button>

              {pageItems.map((entry, index) =>
                entry === 'ellipsis' ? (
                  <span key={`ellipsis-${index}`} className="lc-page-ellipsis" aria-hidden="true">
                    …
                  </span>
                ) : (
                  <button
                    key={entry}
                    type="button"
                    className="btn btn-outline btn-sm lc-page-btn"
                    aria-current={entry === currentPage ? 'page' : undefined}
                    disabled={loading}
                    onClick={() => goToPage(entry)}
                  >
                    {entry}
                  </button>
                )
              )}

              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={currentPage >= totalPages || loading}
                onClick={() => goToPage(currentPage + 1)}
              >
                Next
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={currentPage >= totalPages || loading}
                onClick={() => goToPage(totalPages)}
              >
                Last
              </button>
            </div>

            {totalPages > 1 ? (
              <form className="lc-page-jump" onSubmit={handleJumpSubmit}>
                <label htmlFor={jumpId} className="count-text">
                  Go to page
                </label>
                <input
                  id={jumpId}
                  className="lc-page-input"
                  type="number"
                  min={1}
                  max={totalPages}
                  value={jumpValue}
                  onChange={(event) => setJumpValue(event.target.value)}
                />
                <button type="submit" className="btn btn-outline btn-sm" disabled={loading}>
                  Go
                </button>
              </form>
            ) : null}
          </nav>
        ) : null}
      </div>
    </div>
  );
}
