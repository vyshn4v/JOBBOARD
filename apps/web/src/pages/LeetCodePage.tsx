import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import {
  fetchLeetCodeBoardPage,
  fetchLeetCodeDashboard,
  fetchLeetCodeTags,
  importSolvedLeetCodeBatch,
  saveLeetCodeQuestion,
  searchLeetCodeCatalog,
  syncLeetCodeCatalog,
  updateLeetCodeQuestion,
  type LeetCodeBoardSort
} from '../api/leetcodeApi.js';
import { LeetBoardView } from '../components/leetcode/LeetBoardView.js';
import { LeetCodeDashboard } from '../components/leetcode/LeetCodeDashboard.js';
import {
  LeetCodeSearchView,
  type LeetCodeSearchFiltersState
} from '../components/leetcode/LeetCodeSearchView.js';
import {
  LeetCodeImportModal,
  type ImportProgressState
} from '../components/modals/LeetCodeImportModal.js';
import { LeetCodeNotesModal } from '../components/modals/LeetCodeNotesModal.js';
import type {
  ImportSolvedLeetCodeItemInput,
  LeetCodeCatalogQuestionDto,
  LeetCodeDashboardDto,
  LeetCodeDifficulty,
  LeetCodeQuestionDto,
  LeetCodeSearchResponseDto,
  LeetCodeStatus,
  LeetCodeTagOptionDto,
  LeetCodeTrack
} from '../types/index.js';

export type LeetCodeSubTab = 'dashboard' | 'board' | 'search';

interface LeetCodePageProps {
  activeTab: LeetCodeSubTab;
  onNavigate: (path: string) => void;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

const HERO_COPY: Record<LeetCodeSubTab, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'LeetCode Dashboard',
    subtitle: 'Track JS & SQL solved difficulty breakdowns and work through your daily selected problems.'
  },
  board: {
    title: 'LeetBoard',
    subtitle: 'Your collected LeetCode problem list with status updates, daily scheduling, and study notes.'
  },
  search: {
    title: 'Search Questions',
    subtitle: 'Search problems cached in PostgreSQL, check LeetCode for catalog updates, and add questions to LeetBoard.'
  }
};

const SUB_NAV_ITEMS: Array<{ tab: LeetCodeSubTab; label: string; path: string }> = [
  { tab: 'dashboard', label: 'Dashboard', path: '/leetcode' },
  { tab: 'board', label: 'LeetBoard', path: '/leetcode/board' },
  { tab: 'search', label: 'Search Questions', path: '/leetcode/search' }
];

export function LeetCodePage({ activeTab, onNavigate, onNotify }: LeetCodePageProps) {
  const [dashboard, setDashboard] = useState<LeetCodeDashboardDto | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState<string | null>(null);

  const [boardItems, setBoardItems] = useState<LeetCodeQuestionDto[]>([]);
  const [boardTotal, setBoardTotal] = useState(0);
  const [boardTotalPages, setBoardTotalPages] = useState(1);
  const [boardLoading, setBoardLoading] = useState(false);
  const [boardError, setBoardError] = useState<string | null>(null);
  const [boardFilters, setBoardFilters] = useState<{
    query: string;
    track: LeetCodeTrack | 'ALL';
    difficulty: LeetCodeDifficulty | 'ALL';
    status: LeetCodeStatus | 'ALL';
    sort: LeetCodeBoardSort;
    page: number;
    limit: number;
  }>({
    query: '',
    track: 'ALL',
    difficulty: 'ALL',
    status: 'ALL',
    sort: 'recent',
    page: 1,
    limit: 10
  });

  const [searchResponse, setSearchResponse] = useState<LeetCodeSearchResponseDto | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [tagOptions, setTagOptions] = useState<LeetCodeTagOptionDto[]>([]);
  const [tagsLoading, setTagsLoading] = useState(false);
  const [searchFilters, setSearchFilters] = useState<LeetCodeSearchFiltersState>({
    query: '',
    track: 'ALL',
    difficulty: 'ALL',
    tag: '',
    page: 1,
    limit: 25
  });

  const [syncing, setSyncing] = useState(false);
  const [busyQuestionId, setBusyQuestionId] = useState<string | null>(null);
  const [busySlug, setBusySlug] = useState<string | null>(null);
  const [editingQuestion, setEditingQuestion] = useState<LeetCodeQuestionDto | null>(null);
  const [modalBusy, setModalBusy] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<ImportProgressState | null>(null);
  const autoCheckedStaleRef = useRef(false);

  const loadDashboard = useCallback(async (signal?: AbortSignal) => {
    setDashboardLoading(true);
    setDashboardError(null);
    try {
      const data = await fetchLeetCodeDashboard(signal);
      setDashboard(data);
    } catch (error) {
      if ((error as Error).name !== 'AbortError') {
        setDashboardError(
          error instanceof Error ? error.message : 'Unable to load LeetCode dashboard.'
        );
      }
    } finally {
      setDashboardLoading(false);
    }
  }, []);

  const loadBoard = useCallback(
    async (signal?: AbortSignal) => {
      setBoardLoading(true);
      setBoardError(null);
      try {
        const res = await fetchLeetCodeBoardPage(boardFilters, signal);
        setBoardItems(res.items);
        setBoardTotal(res.total);
        setBoardTotalPages(res.totalPages);
        if (res.page !== boardFilters.page) {
          setBoardFilters((prev) =>
            prev.page === res.page ? prev : { ...prev, page: res.page }
          );
        }
      } catch (error) {
        if ((error as Error).name !== 'AbortError') {
          setBoardError(
            error instanceof Error ? error.message : 'Unable to load LeetBoard.'
          );
        }
      } finally {
        if (!signal?.aborted) {
          setBoardLoading(false);
        }
      }
    },
    [boardFilters]
  );

  const loadSearch = useCallback(
    async (signal?: AbortSignal) => {
      setSearchLoading(true);
      setSearchError(null);
      try {
        const res = await searchLeetCodeCatalog(searchFilters, signal);
        setSearchResponse(res);
      } catch (error) {
        if ((error as Error).name !== 'AbortError') {
          setSearchError(
            error instanceof Error ? error.message : 'Unable to search LeetCode catalog.'
          );
        }
      } finally {
        setSearchLoading(false);
      }
    },
    [searchFilters]
  );

  const loadTags = useCallback(async (signal?: AbortSignal) => {
    setTagsLoading(true);
    try {
      const tags = await fetchLeetCodeTags(signal);
      setTagOptions(tags);
    } catch {
      return;
    } finally {
      setTagsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab !== 'dashboard') {
      return;
    }
    const controller = new AbortController();
    void loadDashboard(controller.signal);
    return () => controller.abort();
  }, [activeTab, loadDashboard]);

  useEffect(() => {
    if (activeTab !== 'board') {
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void loadBoard(controller.signal);
    }, 120);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [activeTab, loadBoard]);

  useEffect(() => {
    if (activeTab !== 'search') {
      return;
    }
    const controller = new AbortController();
    void loadTags(controller.signal);
    return () => controller.abort();
  }, [activeTab, loadTags]);

  useEffect(() => {
    if (activeTab !== 'search') {
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void loadSearch(controller.signal);
    }, 150);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [activeTab, loadSearch]);

  const handleSyncCatalog = useCallback(
    async (force: boolean, silentIfNoChanges = false) => {
      setSyncing(true);
      setSearchError(null);
      try {
        const result = await syncLeetCodeCatalog(force);
        if (result.synced) {
          onNotify(
            `Synced ${result.upsertedCount.toLocaleString()} questions from LeetCode catalog.`
          );
        } else if (!silentIfNoChanges) {
          onNotify(
            result.reason === 'fresh_cache'
              ? 'Catalog checked recently; serving directly from PostgreSQL.'
              : 'LeetCode catalog is already up to date.'
          );
        }
        await Promise.all([
          loadSearch(),
          loadTags(),
          activeTab === 'dashboard' ? loadDashboard() : Promise.resolve()
        ]);
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Unable to sync LeetCode catalog.';
        setSearchError(message);
        if (!silentIfNoChanges) {
          onNotify(message, 'error');
        }
      } finally {
        setSyncing(false);
      }
    },
    [activeTab, loadDashboard, loadSearch, loadTags, onNotify]
  );

  useEffect(() => {
    if (
      activeTab !== 'search' ||
      !searchResponse ||
      autoCheckedStaleRef.current ||
      syncing
    ) {
      return;
    }
    if (searchResponse.syncStatus.catalogCount > 0 && searchResponse.syncStatus.isStale) {
      autoCheckedStaleRef.current = true;
      void handleSyncCatalog(false, true);
    }
  }, [activeTab, handleSyncCatalog, searchResponse, syncing]);

  const handleUpdateQuestion = async (
    questionId: string,
    updates: {
      status?: LeetCodeStatus;
      track?: LeetCodeTrack;
      setForToday?: boolean;
      notes?: string | null;
    },
    successMessage: string
  ) => {
    setBusyQuestionId(questionId);
    try {
      await updateLeetCodeQuestion(questionId, updates);
      onNotify(successMessage);
      if (activeTab === 'dashboard') {
        await loadDashboard();
      } else if (activeTab === 'board') {
        await loadBoard();
      } else {
        await loadSearch();
      }
    } catch (error) {
      onNotify(
        error instanceof Error ? error.message : 'Unable to update question.',
        'error'
      );
    } finally {
      setBusyQuestionId(null);
    }
  };

  const handleAddFromCatalog = async (item: LeetCodeCatalogQuestionDto) => {
    setBusySlug(item.titleSlug);
    try {
      await saveLeetCodeQuestion({
        titleSlug: item.titleSlug,
        frontendQuestionId: item.frontendQuestionId,
        title: item.title,
        difficulty: item.difficulty,
        track: item.track,
        topicTags: item.topicTags,
        acRate: item.acRate,
        isPaidOnly: item.isPaidOnly
      });
      onNotify(`Added "${item.title}" to LeetBoard.`);
      await loadSearch();
    } catch (error) {
      onNotify(
        error instanceof Error ? error.message : 'Unable to add question.',
        'error'
      );
    } finally {
      setBusySlug(null);
    }
  };

  const handleSaveModal = async (
    questionId: string,
    updates: {
      status: LeetCodeStatus;
      track: LeetCodeTrack;
      notes: string | null;
    }
  ) => {
    setModalBusy(true);
    try {
      await updateLeetCodeQuestion(questionId, updates);
      onNotify('Question updated.');
      setEditingQuestion(null);
      if (activeTab === 'dashboard') {
        await loadDashboard();
      } else if (activeTab === 'board') {
        await loadBoard();
      }
    } catch (error) {
      onNotify(
        error instanceof Error ? error.message : 'Unable to save changes.',
        'error'
      );
    } finally {
      setModalBusy(false);
    }
  };

  const handleImportSolved = async (items: ImportSolvedLeetCodeItemInput[]) => {
    const chunkSize = 200;
    const totalBatches = Math.ceil(items.length / chunkSize);
    setImporting(true);
    setImportProgress({
      completedBatches: 0,
      totalBatches,
      importedSoFar: 0
    });

    let importedTotal = 0;
    let unmatchedTotal = 0;

    try {
      for (let index = 0; index < items.length; index += chunkSize) {
        const chunk = items.slice(index, index + chunkSize);
        const result = await importSolvedLeetCodeBatch(chunk);
        importedTotal += result.importedCount;
        unmatchedTotal += result.unmatchedItems.length;
        setImportProgress({
          completedBatches: Math.min(totalBatches, Math.floor(index / chunkSize) + 1),
          totalBatches,
          importedSoFar: importedTotal
        });
      }

      const suffix =
        unmatchedTotal > 0
          ? ` (${unmatchedTotal.toLocaleString()} unmatched items skipped; sync full catalog first if needed)`
          : '';
      onNotify(
        `Imported ${importedTotal.toLocaleString()} solved ${importedTotal === 1 ? 'problem' : 'problems'}.${suffix}`
      );
      setImportOpen(false);
      if (activeTab === 'dashboard') {
        await loadDashboard();
      } else if (activeTab === 'board') {
        await loadBoard();
      } else {
        await loadSearch();
      }
    } catch (error) {
      onNotify(
        error instanceof Error ? error.message : 'Unable to import solved questions.',
        'error'
      );
    } finally {
      setImporting(false);
      setImportProgress(null);
    }
  };

  const handleSubNavClick =
    (path: string) => (event: MouseEvent<HTMLAnchorElement>) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      event.preventDefault();
      onNavigate(path);
    };

  const hero = HERO_COPY[activeTab];

  return (
    <>
      <section className="hero-strip">
        <div className="stripe-container hero-inner">
          <div className="lc-hero-row">
            <div>
              <h1>{hero.title}</h1>
              <p className="hero-sub">{hero.subtitle}</p>
            </div>
            <nav className="lc-subnav" aria-label="LeetCode sections">
              {SUB_NAV_ITEMS.map((item) => (
                <a
                  key={item.tab}
                  href={item.path}
                  className="lc-subnav-link"
                  aria-current={activeTab === item.tab ? 'page' : undefined}
                  onClick={handleSubNavClick(item.path)}
                >
                  {item.label}
                </a>
              ))}
            </nav>
          </div>
        </div>
      </section>

      <div className="stripe-container lc-page-body">
        {activeTab === 'dashboard' ? (
          <LeetCodeDashboard
            dashboard={dashboard}
            loading={dashboardLoading}
            errorMessage={dashboardError}
            busyId={busyQuestionId}
            onNavigate={onNavigate}
            onOpenImport={() => setImportOpen(true)}
            onMarkComplete={(question) =>
              void handleUpdateQuestion(
                question.id,
                { status: 'SOLVED' },
                `Marked "${question.title}" as Solved.`
              )
            }
            onEditNotes={(question) => setEditingQuestion(question)}
          />
        ) : activeTab === 'board' ? (
          <LeetBoardView
            questions={boardItems}
            total={boardTotal}
            totalPages={boardTotalPages}
            loading={boardLoading}
            errorMessage={boardError}
            busyId={busyQuestionId}
            filters={boardFilters}
            onFiltersChange={setBoardFilters}
            onStatusChange={(question, nextStatus) =>
              void handleUpdateQuestion(
                question.id,
                { status: nextStatus },
                `Updated "${question.title}" status.`
              )
            }
            onEditNotes={(question) => setEditingQuestion(question)}
            onNavigate={onNavigate}
            onOpenImport={() => setImportOpen(true)}
          />
        ) : (
          <LeetCodeSearchView
            response={searchResponse}
            tagOptions={tagOptions}
            tagsLoading={tagsLoading}
            loading={searchLoading}
            syncing={syncing}
            errorMessage={searchError}
            busySlug={busySlug}
            filters={searchFilters}
            onFiltersChange={setSearchFilters}
            onSync={(force) => void handleSyncCatalog(force, false)}
            onOpenImport={() => setImportOpen(true)}
            onNavigate={onNavigate}
            onAddToBoard={(item) => void handleAddFromCatalog(item)}
          />
        )}
      </div>

      <LeetCodeImportModal
        open={importOpen}
        busy={importing}
        progress={importProgress}
        onClose={() => setImportOpen(false)}
        onImport={handleImportSolved}
      />

      <LeetCodeNotesModal
        question={editingQuestion}
        busy={modalBusy}
        onClose={() => setEditingQuestion(null)}
        onSave={handleSaveModal}
      />
    </>
  );
}
