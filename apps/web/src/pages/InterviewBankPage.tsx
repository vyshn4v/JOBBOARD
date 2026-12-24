import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type MouseEvent
} from 'react';
import {
  deleteInterviewQuestion,
  fetchInterviewAiStatus,
  fetchInterviewQuestions,
  generateInterviewSolutionStream,
  hasInterviewSolution
} from '../api/interviewBankApi.js';
import { ConfirmDialog } from '../components/common/ConfirmDialog.js';
import { DataTable, type DataTableColumn } from '../components/common/DataTable.js';
import { InterviewQuestionModal } from '../components/modals/InterviewQuestionModal.js';
import { InterviewSolutionModal } from '../components/modals/InterviewSolutionModal.js';
import {
  INTERVIEW_DIFFICULTIES,
  type InterviewAiStatusDto,
  type InterviewBankSort,
  type InterviewDifficulty,
  type InterviewQuestionDto,
  type InterviewSolutionFilter,
  type InterviewTagMatchMode,
  type InterviewTagOptionDto
} from '../types/index.js';

interface InterviewBankPageProps {
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

const TABLE_COLUMNS: DataTableColumn[] = [
  { key: 'question', label: 'Question' },
  { key: 'tags', label: 'Tags' },
  { key: 'difficulty', label: 'Difficulty' },
  { key: 'solution', label: 'Solution' },
  { key: 'updated', label: 'Updated' },
  { key: 'action', label: 'Action' }
];

function formatDifficulty(difficulty: InterviewDifficulty | null): string {
  if (difficulty === 'EASY') {
    return 'Easy';
  }
  if (difficulty === 'MEDIUM') {
    return 'Medium';
  }
  if (difficulty === 'HARD') {
    return 'Hard';
  }
  return '—';
}

function truncateText(value: string, maxLength: number): string {
  if (value.length <= maxLength) {
    return value;
  }
  return `${value.slice(0, maxLength - 1).trimEnd()}…`;
}

export function InterviewBankPage({ onNotify }: InterviewBankPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [tagSearch, setTagSearch] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [tagMode, setTagMode] = useState<InterviewTagMatchMode>('any');
  const [solutionFilter, setSolutionFilter] = useState<InterviewSolutionFilter>('ALL');
  const [difficultyFilter, setDifficultyFilter] = useState<InterviewDifficulty | 'ALL'>('ALL');
  const [sortBy, setSortBy] = useState<InterviewBankSort>('recent');

  const [items, setItems] = useState<InterviewQuestionDto[]>([]);
  const [tags, setTags] = useState<InterviewTagOptionDto[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [solvedCount, setSolvedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [aiStatus, setAiStatus] = useState<InterviewAiStatusDto | null>(null);
  const [checkingAi, setCheckingAi] = useState(false);

  const [questionModalOpen, setQuestionModalOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<InterviewQuestionDto | null>(null);
  const [solutionTarget, setSolutionTarget] = useState<InterviewQuestionDto | null>(null);
  const [confirmGenerationTarget, setConfirmGenerationTarget] = useState<{
    question: InterviewQuestionDto;
    force: boolean;
  } | null>(null);
  const [generatingIds, setGeneratingIds] = useState<Record<string, boolean>>({});
  const [deleteTarget, setDeleteTarget] = useState<InterviewQuestionDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  const abortControllersRef = useRef<Map<string, AbortController>>(new Map());
  const mountedRef = useRef(true);

  const searchInputId = useId();
  const tagSearchId = useId();
  const solutionSelectId = useId();
  const difficultySelectId = useId();
  const sortSelectId = useId();

  useEffect(() => {
    mountedRef.current = true;
    const controllers = abortControllersRef.current;
    return () => {
      mountedRef.current = false;
      for (const controller of controllers.values()) {
        controller.abort();
      }
      controllers.clear();
    };
  }, []);

  const loadQuestions = useCallback(
    async (signal?: AbortSignal, options?: { silent?: boolean }) => {
      if (!options?.silent) {
        setLoading(true);
      }
      setErrorMessage(null);
      try {
        const res = await fetchInterviewQuestions(
          {
            query: searchQuery,
            tags: selectedTags,
            tagMode,
            solution: solutionFilter,
            difficulty: difficultyFilter,
            sort: sortBy
          },
          signal
        );
        setItems(res.items);
        setTags(res.tags);
        setTotalCount(res.totalCount);
        setSolvedCount(res.solvedCount);
        setSolutionTarget((prev) => {
          if (!prev) {
            return null;
          }
          return res.items.find((item) => item.id === prev.id) ?? prev;
        });
      } catch (error) {
        if ((error as Error).name !== 'AbortError') {
          setErrorMessage(
            error instanceof Error ? error.message : 'Unable to load Interview Bank.'
          );
        }
      } finally {
        if (!signal?.aborted && !options?.silent) {
          setLoading(false);
        }
      }
    },
    [searchQuery, selectedTags, tagMode, solutionFilter, difficultyFilter, sortBy]
  );

  const loadAiStatus = useCallback(async (signal?: AbortSignal) => {
    setCheckingAi(true);
    try {
      const status = await fetchInterviewAiStatus(signal);
      setAiStatus(status);
    } catch {
      return;
    } finally {
      if (!signal?.aborted) {
        setCheckingAi(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void loadQuestions(controller.signal);
    }, 120);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadQuestions]);

  useEffect(() => {
    const controller = new AbortController();
    void loadAiStatus(controller.signal);
    return () => controller.abort();
  }, [loadAiStatus]);

  const visibleRailTags = useMemo(() => {
    const q = tagSearch.trim().toLowerCase();
    if (!q) {
      return tags;
    }
    return tags.filter(
      (tag) => tag.slug.toLowerCase().includes(q) || tag.label.toLowerCase().includes(q)
    );
  }, [tags, tagSearch]);

  const toggleTagFilter = (slug: string) => {
    setSelectedTags((prev) =>
      prev.includes(slug) ? prev.filter((item) => item !== slug) : [...prev, slug]
    );
  };

  const resetAllFilters = () => {
    setSearchQuery('');
    setTagSearch('');
    setSelectedTags([]);
    setTagMode('any');
    setSolutionFilter('ALL');
    setDifficultyFilter('ALL');
    setSortBy('recent');
  };

  const handleQuestionSaved = () => {
    void loadQuestions();
  };

  const startRowGeneration = useCallback(
    async (targetQuestion: InterviewQuestionDto, force: boolean) => {
      const existingController = abortControllersRef.current.get(targetQuestion.id);
      if (existingController) {
        existingController.abort();
      }
      const controller = new AbortController();
      abortControllersRef.current.set(targetQuestion.id, controller);

      setGeneratingIds((prev) => ({ ...prev, [targetQuestion.id]: true }));

      try {
        const result = await generateInterviewSolutionStream(
          targetQuestion.id,
          { force },
          { signal: controller.signal }
        );
        if (controller.signal.aborted || !mountedRef.current) {
          return;
        }
        const updated = result.question;
        setItems((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
        );
        setSolutionTarget((prev) => (prev?.id === updated.id ? updated : prev));
        onNotify(
          force ? 'AI solution regenerated and saved.' : 'AI solution generated and saved.'
        );
        void loadQuestions(undefined, { silent: true });
      } catch (error) {
        if (!controller.signal.aborted && mountedRef.current) {
          onNotify(
            error instanceof Error ? error.message : 'Unable to generate AI solution.',
            'error'
          );
        }
      } finally {
        if (abortControllersRef.current.get(targetQuestion.id) === controller) {
          abortControllersRef.current.delete(targetQuestion.id);
        }
        if (mountedRef.current) {
          setGeneratingIds((prev) => {
            if (!prev[targetQuestion.id]) {
              return prev;
            }
            const next = { ...prev };
            delete next[targetQuestion.id];
            return next;
          });
        }
      }
    },
    [loadQuestions, onNotify]
  );

  const handleRequestGeneration = useCallback(
    (question: InterviewQuestionDto) => {
      if (generatingIds[question.id]) {
        return;
      }
      setConfirmGenerationTarget({
        question,
        force: hasInterviewSolution(question)
      });
    },
    [generatingIds]
  );

  const handleConfirmGeneration = () => {
    if (!confirmGenerationTarget) {
      return;
    }
    const target = confirmGenerationTarget;
    setConfirmGenerationTarget(null);
    setSolutionTarget(null);
    void startRowGeneration(target.question, target.force);
  };

  const handleRowClick = (
    event: MouseEvent<HTMLTableRowElement>,
    question: InterviewQuestionDto
  ) => {
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, a, input, select, textarea, summary')) {
      return;
    }
    const selection = window.getSelection()?.toString() ?? '';
    if (selection.trim().length > 0) {
      return;
    }
    setSolutionTarget(question);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) {
      return;
    }
    const deletingId = deleteTarget.id;
    abortControllersRef.current.get(deletingId)?.abort();
    setDeleting(true);
    try {
      await deleteInterviewQuestion(deletingId);
      if (solutionTarget?.id === deletingId) {
        setSolutionTarget(null);
      }
      if (confirmGenerationTarget?.question.id === deletingId) {
        setConfirmGenerationTarget(null);
      }
      onNotify('Deleted interview question.');
      setDeleteTarget(null);
      await loadQuestions();
    } catch (error) {
      onNotify(
        error instanceof Error ? error.message : 'Unable to delete interview question.',
        'error'
      );
    } finally {
      setDeleting(false);
    }
  };

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    selectedTags.length > 0 ||
    solutionFilter !== 'ALL' ||
    difficultyFilter !== 'ALL' ||
    sortBy !== 'recent';

  return (
    <section className="stripe-container">
      <div className="hero-strip">
        <h1>
          Interview Bank.{' '}
          <span className="headline-muted">
            Store technical questions, filter by topic tags, and persist AI-generated solutions.
          </span>
        </h1>
        <button
          type="button"
          className="btn btn-stripe"
          onClick={() => {
            setEditingQuestion(null);
            setQuestionModalOpen(true);
          }}
        >
          + Add question
        </button>
      </div>

      <div className="careers-split">
        <aside className="filter-rail" aria-label="Interview Bank filters">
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
                    placeholder="Question, tag, answer"
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                  />
                </div>
              </div>

              <div className="rail-section">
                <div className="ib-rail-head-row">
                  <span className="rail-heading">Filter by tags</span>
                  {selectedTags.length > 0 ? (
                    <button
                      type="button"
                      className="btn-link reset-link"
                      onClick={() => setSelectedTags([])}
                    >
                      Clear ({selectedTags.length})
                    </button>
                  ) : null}
                </div>

                {tags.length > 6 ? (
                  <>
                    <label className="sr-only-label" htmlFor={tagSearchId}>
                      Find tag
                    </label>
                    <input
                      id={tagSearchId}
                      type="search"
                      className="stripe-input"
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      placeholder="Filter tags (js, sql, dsa)..."
                      value={tagSearch}
                      onChange={(event) => setTagSearch(event.target.value)}
                    />
                  </>
                ) : null}

                {visibleRailTags.length === 0 ? (
                  <p className="field-hint ib-no-tags-hint">
                    {tags.length === 0
                      ? 'Add tags like js, sql, or dsa to questions to filter here.'
                      : 'No matching tags.'}
                  </p>
                ) : (
                  <div className="ib-rail-tags" role="group" aria-label="Topic tags">
                    {visibleRailTags.map((tag) => {
                      const active = selectedTags.includes(tag.slug);
                      return (
                        <button
                          key={tag.slug}
                          type="button"
                          className={`ib-filter-chip ${active ? 'is-active' : ''}`}
                          aria-pressed={active}
                          onClick={() => toggleTagFilter(tag.slug)}
                        >
                          <span>{tag.label}</span>
                          <span className="ib-filter-chip-count">{tag.questionCount}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {selectedTags.length > 1 ? (
                  <div className="ib-tag-mode-row" role="group" aria-label="Tag match mode">
                    <button
                      type="button"
                      className={`ib-mode-btn ${tagMode === 'any' ? 'is-active' : ''}`}
                      aria-pressed={tagMode === 'any'}
                      onClick={() => setTagMode('any')}
                    >
                      Any tag
                    </button>
                    <button
                      type="button"
                      className={`ib-mode-btn ${tagMode === 'all' ? 'is-active' : ''}`}
                      aria-pressed={tagMode === 'all'}
                      onClick={() => setTagMode('all')}
                    >
                      All tags
                    </button>
                  </div>
                ) : null}
              </div>

              <div className="rail-section">
                <label className="rail-heading" htmlFor={solutionSelectId}>
                  Solution status
                </label>
                <select
                  id={solutionSelectId}
                  name="solution"
                  className="stripe-select"
                  value={solutionFilter}
                  onChange={(event) =>
                    setSolutionFilter(event.target.value as InterviewSolutionFilter)
                  }
                >
                  <option value="ALL">All questions</option>
                  <option value="HAS_SOLUTION">Persisted solution</option>
                  <option value="NEEDS_SOLUTION">Needs AI solution</option>
                </select>
              </div>

              <div className="rail-section">
                <label className="rail-heading" htmlFor={difficultySelectId}>
                  Difficulty
                </label>
                <select
                  id={difficultySelectId}
                  name="difficulty"
                  className="stripe-select"
                  value={difficultyFilter}
                  onChange={(event) =>
                    setDifficultyFilter(event.target.value as InterviewDifficulty | 'ALL')
                  }
                >
                  <option value="ALL">All difficulties</option>
                  {INTERVIEW_DIFFICULTIES.map((level) => (
                    <option key={level} value={level}>
                      {formatDifficulty(level)}
                    </option>
                  ))}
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
                  onChange={(event) => setSortBy(event.target.value as InterviewBankSort)}
                >
                  <option value="recent">Sort: Recently updated</option>
                  <option value="oldest">Sort: Oldest first</option>
                  <option value="title">Sort: Title A–Z</option>
                  <option value="solved">Sort: Recently generated</option>
                </select>

                <button
                  type="button"
                  className="btn-link reset-link"
                  onClick={resetAllFilters}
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

          <div className="lc-sync-panel ib-status-panel">
            <div className="lc-sync-info">
              <span className="lc-sync-title">
                Saved Questions: <strong>{totalCount}</strong>
                {' · '}
                Persisted AI Solutions: <strong>{solvedCount}</strong>
              </span>
              <span className="lc-sync-meta">
                {aiStatus
                  ? aiStatus.message
                  : checkingAi
                    ? 'Checking AI engine...'
                    : 'AI engine status unavailable.'}
              </span>
            </div>
            <div className="action-cell-group">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={checkingAi}
                onClick={() => void loadAiStatus()}
              >
                {checkingAi ? 'Checking AI...' : 'Refresh AI Status'}
              </button>
            </div>
          </div>

          <div className="table-meta-bar ib-meta-bar">
            <span className="count-text">
              {loading
                ? 'Loading questions...'
                : `${items.length} ${items.length === 1 ? 'question' : 'questions'}${
                    hasActiveFilters ? ` (filtered from ${totalCount})` : ''
                  }`}
            </span>

            {selectedTags.length > 0 ? (
              <div className="tag-list" aria-label="Active tag filters">
                {selectedTags.map((slug) => (
                  <span key={slug} className="stripe-tag ib-active-filter-chip">
                    <span>#{slug}</span>
                    <button
                      type="button"
                      className="tag-remove-btn"
                      aria-label={`Remove tag filter ${slug}`}
                      onClick={() => toggleTagFilter(slug)}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            ) : null}
          </div>

          <DataTable
            tableId="interview-bank-table"
            captionId="interview-bank-caption"
            caption="Stored interview questions and persisted AI solutions"
            columns={TABLE_COLUMNS}
          >
            {items.length === 0 ? (
              <tr>
                <td colSpan={6} className="empty-cell">
                  {loading
                    ? 'Loading interview questions...'
                    : hasActiveFilters
                      ? 'No questions match your current filters.'
                      : 'Your Interview Bank is empty. Click "+ Add question" to store your first interview question.'}
                </td>
              </tr>
            ) : (
              items.map((question) => {
                const hasSolution = hasInterviewSolution(question);
                const isGenerating = Boolean(generatingIds[question.id]);
                return (
                  <tr
                    key={question.id}
                    className={`ib-question-row ${isGenerating ? 'is-generating' : ''}`}
                    onClick={(event) => handleRowClick(event, question)}
                  >
                    <th scope="row">
                      <button
                        type="button"
                        className="role-link-btn ib-question-btn"
                        onClick={() => setSolutionTarget(question)}
                      >
                        {question.title}
                      </button>
                      {question.promptDetails ? (
                        <span className="role-sub">
                          {truncateText(question.promptDetails, 110)}
                        </span>
                      ) : null}
                    </th>
                    <td>
                      {question.tags.length > 0 ? (
                        <div className="lc-tag-list">
                          {question.tags.map((tag) => {
                            const active = selectedTags.includes(tag.slug);
                            return (
                              <button
                                key={tag.slug}
                                type="button"
                                className={`lc-tag-chip ${active ? 'is-active' : ''}`}
                                aria-pressed={active}
                                aria-label={`Filter by tag ${tag.label}`}
                                onClick={() => toggleTagFilter(tag.slug)}
                              >
                                {tag.label}
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      {question.difficulty ? (
                        <span className={`lc-badge lc-diff-${question.difficulty}`}>
                          {formatDifficulty(question.difficulty)}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      {isGenerating ? (
                        <div className="ib-generating-status">
                          <div className="ib-generating-row-head">
                            <progress
                              aria-label={`Generating AI solution for ${question.title}`}
                              className="ib-row-spinner"
                            />
                            <span className="ib-status-pill is-generating">Generating...</span>
                          </div>
                          <div className="ib-row-progress-track" aria-hidden="true">
                            <span className="ib-row-progress-bar" />
                          </div>
                        </div>
                      ) : hasSolution ? (
                        <div className="ib-solution-cell">
                          <span className="ib-status-pill is-persisted">Saved</span>
                          {question.solutionModel ? (
                            <span className="role-sub">{question.solutionModel}</span>
                          ) : null}
                        </div>
                      ) : (
                        <span className="ib-status-pill is-pending">Not generated</span>
                      )}
                    </td>
                    <td className="tabular-cell">{question.updatedAt.slice(0, 10)}</td>
                    <td>
                      <div className="action-cell-group">
                        <button
                          type="button"
                          className={`btn btn-sm ${
                            isGenerating || hasSolution ? 'btn-outline' : 'btn-stripe'
                          }`}
                          disabled={isGenerating}
                          aria-label={
                            isGenerating
                              ? `Generating solution for ${question.title}`
                              : hasSolution
                                ? `Regenerate solution for ${question.title}`
                                : `Solution for ${question.title}`
                          }
                          onClick={() => handleRequestGeneration(question)}
                        >
                          {isGenerating
                            ? 'Generating...'
                            : hasSolution
                              ? 'Regenerate solution'
                              : 'Solution'}
                        </button>
                        <button
                          type="button"
                          className="btn-link"
                          disabled={isGenerating}
                          aria-label={`Edit ${question.title}`}
                          onClick={() => {
                            setEditingQuestion(question);
                            setQuestionModalOpen(true);
                          }}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn-link btn-link-danger"
                          aria-label={`Delete ${question.title}`}
                          onClick={() => setDeleteTarget(question)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </DataTable>
        </div>
      </div>

      <InterviewQuestionModal
        open={questionModalOpen}
        editingQuestion={editingQuestion}
        existingTags={tags}
        onClose={() => {
          setQuestionModalOpen(false);
          setEditingQuestion(null);
        }}
        onSaved={handleQuestionSaved}
        onNotify={onNotify}
      />

      <InterviewSolutionModal
        question={solutionTarget}
        isGenerating={Boolean(solutionTarget && generatingIds[solutionTarget.id])}
        onClose={() => setSolutionTarget(null)}
        onRequestRegenerate={handleRequestGeneration}
      />

      <ConfirmDialog
        open={confirmGenerationTarget !== null}
        title={
          confirmGenerationTarget?.force
            ? 'Regenerate AI solution?'
            : 'Generate AI solution?'
        }
        description={
          confirmGenerationTarget ? (
            confirmGenerationTarget.force ? (
              <>
                Regenerate and overwrite the saved AI solution for{' '}
                <strong>{confirmGenerationTarget.question.title}</strong>?
              </>
            ) : (
              <>
                Generate and save an AI solution for{' '}
                <strong>{confirmGenerationTarget.question.title}</strong>?
              </>
            )
          ) : (
            ''
          )
        }
        confirmLabel={
          confirmGenerationTarget?.force ? 'Regenerate solution' : 'Generate solution'
        }
        onCancel={() => setConfirmGenerationTarget(null)}
        onConfirm={handleConfirmGeneration}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete interview question?"
        description={
          deleteTarget ? (
            <>
              Permanently remove <strong>{deleteTarget.title}</strong> and its persisted AI
              solution from your Interview Bank?
            </>
          ) : (
            ''
          )
        }
        confirmLabel="Delete question"
        busyLabel="Deleting..."
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </section>
  );
}
