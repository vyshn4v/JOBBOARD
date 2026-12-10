import { DataTable, type DataTableColumn } from '../common/DataTable.js';
import type {
  LeetCodeDashboardDto,
  LeetCodeQuestionDto
} from '../../types/index.js';
import { DifficultyDonutChart } from './DifficultyDonutChart.js';
import {
  DifficultyBadge,
  LeetCodeStatusBadge,
  TrackBadge,
  UrgencyDateBadge,
  formatProblemUrl,
  formatSyncDateTime,
  getUrgencyRowClass
} from './leetcodeHelpers.js';

const DAILY_COLUMNS: DataTableColumn[] = [
  { key: 'problem', label: 'Problem' },
  { key: 'track', label: 'Track' },
  { key: 'difficulty', label: 'Difficulty' },
  { key: 'date', label: 'Date' },
  { key: 'status', label: 'Status' },
  { key: 'notes', label: 'Notes' },
  { key: 'action', label: 'Action' }
];

interface LeetCodeDashboardProps {
  dashboard: LeetCodeDashboardDto | null;
  loading: boolean;
  errorMessage: string | null;
  busyId: string | null;
  onNavigate: (path: string) => void;
  onOpenImport: () => void;
  onMarkComplete: (question: LeetCodeQuestionDto) => void;
  onEditNotes: (question: LeetCodeQuestionDto) => void;
}

export function LeetCodeDashboard({
  dashboard,
  loading,
  errorMessage,
  busyId,
  onNavigate,
  onOpenImport,
  onMarkComplete,
  onEditNotes
}: LeetCodeDashboardProps) {
  if (loading && !dashboard) {
    return (
      <div className="loading-state" role="status" aria-live="polite">
        Loading LeetCode dashboard...
      </div>
    );
  }

  if (!dashboard) {
    return (
      <div className="alert-error" role="alert">
        {errorMessage ?? 'Unable to load LeetCode dashboard.'}
      </div>
    );
  }

  return (
    <div className="lc-stack">
      <div className="donut-grid">
        <DifficultyDonutChart
          title="JS Solved"
          subtitle="JavaScript & Algorithms"
          counts={dashboard.jsSolved}
        />
        <DifficultyDonutChart
          title="SQL Solved"
          subtitle="Database & Queries"
          counts={dashboard.sqlSolved}
        />
      </div>

      <section className="lc-section" aria-labelledby="daily-tasks-heading">
        <div className="table-meta-bar lc-section-bar">
          <div>
            <h2 id="daily-tasks-heading" className="lc-section-title">
              Active &amp; Today&apos;s Tasks
            </h2>
            <p className="count-text">
              {dashboard.dailyTasks.length}{' '}
              {dashboard.dailyTasks.length === 1 ? 'problem' : 'problems'} active or finished today
              {' · '}
              Catalog synced: {formatSyncDateTime(dashboard.syncStatus.lastSyncedAt)}
            </p>
          </div>
          <div className="action-cell-group">
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={onOpenImport}
            >
              Import Solved JSON
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => onNavigate('/leetcode/board')}
            >
              View LeetBoard ({dashboard.totalInBoard})
            </button>
            <button
              type="button"
              className="btn btn-stripe btn-sm"
              onClick={() => onNavigate('/leetcode/search')}
            >
              Pick from Search Questions
            </button>
          </div>
        </div>

        <DataTable
          tableId="leetcode-daily-table"
          captionId="leetcode-daily-caption"
          caption="Active and today's LeetCode practice problems"
          columns={DAILY_COLUMNS}
        >
          {dashboard.dailyTasks.length === 0 ? (
            <tr>
              <td colSpan={7} className="empty-cell">
                No active questions right now. Pick a question from Search Questions to start practicing.
              </td>
            </tr>
          ) : (
            dashboard.dailyTasks.map((question) => {
              const isBusy = busyId === question.id;
              const isSolved = question.status === 'SOLVED';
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
                    <LeetCodeStatusBadge status={question.status} />
                  </td>
                  <td className="lc-notes-cell">
                    {question.notes ? question.notes : '—'}
                  </td>
                  <td>
                    <div className="action-cell-group">
                      {!isSolved ? (
                        <button
                          type="button"
                          className="btn btn-stripe btn-sm"
                          disabled={isBusy}
                          aria-label={`Mark Complete: ${question.title}`}
                          onClick={() => onMarkComplete(question)}
                        >
                          {isBusy ? 'Saving...' : 'Mark Complete'}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={isBusy}
                        aria-label={`Notes: ${question.title}`}
                        onClick={() => onEditNotes(question)}
                      >
                        Notes
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })
          )}
        </DataTable>
      </section>
    </div>
  );
}
