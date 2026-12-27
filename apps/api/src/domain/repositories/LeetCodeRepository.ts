import type {
  ImportSolvedLeetCodeQuestionsResultDto,
  LeetCodeActiveQuestionSummaryDto,
  LeetCodeCatalogSyncStatusDto,
  LeetCodeDashboardDto,
  LeetCodeDifficulty,
  LeetCodeQuestionDto,
  LeetCodeSearchResponseDto,
  LeetCodeStatus,
  LeetCodeTagDto,
  LeetCodeTagOptionDto,
  LeetCodeTrack,
  PaginatedResponseDto,
  PaginationParams,
  UpdateLeetCodeQuestionInput
} from '@jobboard/shared';
import type { LeetCodeCatalogEntry } from '../entities/LeetCodeQuestion.js';

export interface LeetCodeCatalogSearchFilters {
  query?: string;
  difficulty?: LeetCodeDifficulty;
  track?: LeetCodeTrack;
  tag?: string;
  page: number;
  limit: number;
  staleThresholdMs: number;
}

export interface LeetCodeBoardFilters {
  query?: string;
  difficulty?: LeetCodeDifficulty;
  track?: LeetCodeTrack;
  status?: LeetCodeStatus;
  sort?: 'recent' | 'solved' | 'difficulty' | 'title';
}

export interface UpsertBoardQuestionParams {
  frontendQuestionId: string | null;
  title: string;
  titleSlug: string;
  difficulty: LeetCodeDifficulty;
  track: LeetCodeTrack;
  topicTags: LeetCodeTagDto[];
  acRate: number | null;
  isPaidOnly: boolean;
  status?: LeetCodeStatus;
  setForToday?: boolean;
  notes?: string | null;
}

export interface ImportSolvedBatchItem {
  titleSlug: string;
  frontendQuestionId: string;
  title: string;
  difficulty: LeetCodeDifficulty;
  track: LeetCodeTrack;
  solvedAt: string;
}

export interface LeetCodeRepository {
  getCatalogSyncStatus(staleThresholdMs: number): Promise<LeetCodeCatalogSyncStatusDto>;
  touchCatalogChecked(remoteTotal: number, latestFrontendId: string | null): Promise<void>;
  upsertCatalogBatch(items: LeetCodeCatalogEntry[]): Promise<number>;
  finalizeCatalogSync(remoteTotal: number, latestFrontendId: string | null): Promise<void>;
  listCatalogTags(): Promise<LeetCodeTagOptionDto[]>;
  searchCatalog(
    userId: string,
    filters: LeetCodeCatalogSearchFilters
  ): Promise<LeetCodeSearchResponseDto>;
  findCatalogBySlug(titleSlug: string): Promise<LeetCodeCatalogEntry | null>;
  findActiveUnsolvedQuestion(userId: string): Promise<LeetCodeActiveQuestionSummaryDto | null>;
  getDashboard(userId: string, staleThresholdMs: number): Promise<LeetCodeDashboardDto>;
  listBoard(userId: string, filters: LeetCodeBoardFilters): Promise<LeetCodeQuestionDto[]>;
  listBoardPage(
    userId: string,
    filters: LeetCodeBoardFilters,
    pagination: PaginationParams
  ): Promise<PaginatedResponseDto<LeetCodeQuestionDto>>;
  upsertBoardQuestion(
    userId: string,
    params: UpsertBoardQuestionParams
  ): Promise<LeetCodeQuestionDto>;
  importSolvedQuestions(
    userId: string,
    items: ImportSolvedBatchItem[]
  ): Promise<ImportSolvedLeetCodeQuestionsResultDto>;
  updateBoardQuestion(
    userId: string,
    questionId: string,
    input: UpdateLeetCodeQuestionInput
  ): Promise<LeetCodeQuestionDto | null>;
  deleteBoardQuestion(userId: string, questionId: string): Promise<boolean>;
}
