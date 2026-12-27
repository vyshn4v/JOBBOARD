import type { LeetCodeBoardSort } from '../../api/leetcodeApi.js';
import {
  LEETCODE_DIFFICULTIES,
  LEETCODE_STATUSES,
  LEETCODE_TRACKS,
  type LeetCodeDifficulty,
  type LeetCodeQuestionDto,
  type LeetCodeStatus,
  type LeetCodeTrack
} from '../../types/index.js';
import { DataTable, type DataTableColumn } from '../common/DataTable.js';
import {
  PaginationBar,
  PerPageSelect,
  formatPaginationSummary
} from '../common/PaginationBar.js';
import {
  DifficultyBadge,
  TrackBadge,
  UrgencyDateBadge,
  formatDifficultyLabel,
  formatProblemUrl,
  formatStatusLabel,
  getUrgencyRowClass
} from './leetcodeHelpers.js';

const BOARD_COLUMNS: DataTableColumn[] = [
  { key: 'problem', label: 'Problem' },
  { key: 'track', label: 'Track' },
  { key: 'difficulty', label: 'Difficulty' },
  { key: 'date', label: 'Date' },
  { key: 'status', label: 'Status' },
  { key: 'notes', label: 'Notes' },
  { key: 'action', label: 'Action' }
];

interface LeetBoardFiltersState {
  query: string;
  track: LeetCodeTrack | 'ALL';
  difficulty: LeetCodeDifficulty | 'ALL';
  status: LeetCodeStatus | 'ALL';
  sort: LeetCodeBoardSort;
  page: number;
  limit: number;
}

interface LeetBoardViewProps {
  questions: LeetCodeQuestionDto[];
  total: number;
  totalPages: number;
  loading: boolean;
  errorMessage: string | null;
  busyId: string | null;
  filters: LeetBoardFiltersState;
  onFiltersChange: (next: LeetBoardFiltersState) => void;
  onStatusChange: (question: LeetCodeQuestionDto, status: LeetCodeStatus) => void;
  onEditNotes: (question: LeetCodeQuestionDto) => void;
  onNavigate: (path: string) => void;
  onOpenImport: () => void;
}

export function LeetBoardView({
  questions,
  total,
  totalPages,
  loading,
  errorMessage,
  busyId,
  filters,
  onFiltersChange,
  onStatusChange,
  onEditNotes,
  onNavigate,
  onOpenImport
}: LeetBoardViewProps) {
  return (
    <div className="careers-split">
      <aside className="filter-rail" aria-label="LeetBoard filters">
        <search>
          <form
            className="rail-form"
            onSubmit={(event) => {
              event.preventDefault();
            }}
          >
            <div className="rail-section">
              <label className="rail-heading" htmlFor="leetboard-search">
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
                  id="leetboard-search"
                  name="q"
                  type="search"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="Title, #id, or notes"
                  value={filters.query}
                  onChange={(event) =>
                    onFiltersChange({ ...filters, query: event.target.value, page: 1 })
                  }
                />
              </div>
            </div>

            <div className="rail-section">
              <label className="rail-heading" htmlFor="leetboard-track">
                Track
              </label>
              <select
                id="leetboard-track"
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
              <label className="rail-heading" htmlFor="leetboard-difficulty">
                Difficulty
              </label>
              <select
                id="leetboard-difficulty"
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
              <label className="rail-heading" htmlFor="leetboard-status">
                Status
              </label>
              <select
                id="leetboard-status"
                className="stripe-select"
                value={filters.status}
                onChange={(event) =>
                  onFiltersChange({
                    ...filters,
                    status: event.target.value as LeetCodeStatus | 'ALL',
                    page: 1
                  })
                }
              >
                <option value="ALL">All statuses</option>
                {LEETCODE_STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {formatStatusLabel(value)}
                  </option>
                ))}
              </select>
            </div>

            <div className="rail-section">
              <label className="rail-heading" htmlFor="leetboard-sort">
                Sort by
              </label>
              <select
                id="leetboard-sort"
                className="stripe-select"
                value={filters.sort}
                onChange={(event) =>
                  onFiltersChange({
                    ...filters,
                    sort: event.target.value as LeetCodeBoardSort,
                    page: 1
                  })
                }
              >
                <option value="recent">Sort: Active &amp; recent</option>
                <option value="solved">Sort: Recently solved</option>
                <option value="difficulty">Sort: Difficulty</option>
                <option value="title">Sort: Title</option>
              </select>

              <button
                type="button"
                className="btn-link reset-link"
                onClick={() =>
                  onFiltersChange({
                    query: '',
                    track: 'ALL',
                    difficulty: 'ALL',
                    status: 'ALL',
                    sort: 'recent',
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

        <div className="table-meta-bar lc-meta-wrap">
          <span className="count-text">
            {loading
              ? 'Loading LeetBoard...'
              : `${formatPaginationSummary(
                  'question',
                  'questions',
                  total,
                  filters.page,
                  filters.limit,
                  totalPages
                )} in LeetBoard`}
          </span>
          <div className="action-cell-group">
            <PerPageSelect
              value={filters.limit}
              disabled={loading}
              onChange={(nextLimit) =>
                onFiltersChange({ ...filters, limit: nextLimit, page: 1 })
              }
            />
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={onOpenImport}
            >
              Import Solved JSON
            </button>
            <button
              type="button"
              className="btn btn-stripe btn-sm"
              onClick={() => onNavigate('/leetcode/search')}
            >
              + Add from Search Questions
            </button>
          </div>
        </div>

        <DataTable
          tableId="leetcode-board-table"
          captionId="leetcode-board-caption"
          caption="Saved LeetCode practice questions in LeetBoard"
          columns={BOARD_COLUMNS}
        >
          {questions.length === 0 ? (
            <tr>
              <td colSpan={7} className="empty-cell">
                {loading
                  ? 'Loading saved questions...'
                  : 'No questions match your filters yet. Pick problems in Search Questions to add them here.'}
              </td>
            </tr>
          ) : (
            questions.map((question) => {
              const isBusy = busyId === question.id;
              return (
                <tr key={question.id} className={getUrgencyRowClass(question.urgency)}>
                  <th scope="row">
                    <a
                      className="company-cell lc-problem-link"
                      href={formatProblemUrl(question.titleSlug)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {question.frontendQuestionId
                        ? `#${question.frontendQuestionId} · ${question.title}`
                        : question.title}
                    </a>
                    <span className="role-sub">
                      {question.topicTags.slice(0, 3).map((tag) => tag.name).join(', ') ||
                        question.titleSlug}
                    </span>
                  </th>
                  <td>
                    <TrackBadge track={question.track} />
                  </td>
                  <td>
                    <DifficultyBadge difficulty={question.difficulty} />
                  </td>
                  <td>
                    <UrgencyDateBadge
                      urgency={question.urgency}
                      assignedDate={question.assignedDate}
                      solvedAt={question.solvedAt}
                    />
                  </td>
                  <td>
                    <select
                      className="lc-inline-select"
                      aria-label={`Status for ${question.title}`}
                      value={question.status}
                      disabled={isBusy}
                      onChange={(event) =>
                        onStatusChange(question, event.target.value as LeetCodeStatus)
                      }
                    >
                      {LEETCODE_STATUSES.map((value) => (
                        <option key={value} value={value}>
                          {formatStatusLabel(value)}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="lc-notes-cell">
                    {question.notes ? question.notes : '—'}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={isBusy}
                      aria-label={`Notes: ${question.title}`}
                      onClick={() => onEditNotes(question)}
                    >
                      Notes
                    </button>
                  </td>
                </tr>
              );
            })
          )}
        </DataTable>

        <div className="table-pagination-wrap">
          <PaginationBar
            ariaLabel="LeetBoard pagination"
            page={filters.page}
            totalPages={totalPages}
            total={total}
            loading={loading}
            onPageChange={(nextPage) => onFiltersChange({ ...filters, page: nextPage })}
          />
        </div>
      </div>
    </div>
  );
}
