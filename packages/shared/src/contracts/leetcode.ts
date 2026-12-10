export const LEETCODE_DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD'] as const;
export type LeetCodeDifficulty = (typeof LEETCODE_DIFFICULTIES)[number];

export const LEETCODE_TRACKS = ['JS', 'SQL'] as const;
export type LeetCodeTrack = (typeof LEETCODE_TRACKS)[number];

export const LEETCODE_STATUSES = ['TODO', 'ATTEMPTED', 'SOLVED'] as const;
export type LeetCodeStatus = (typeof LEETCODE_STATUSES)[number];

export const LEETCODE_URGENCIES = ['TODAY', 'DELAYED', 'TOO_DELAYED', 'SOLVED'] as const;
export type LeetCodeUrgency = (typeof LEETCODE_URGENCIES)[number];

export interface LeetCodeTagDto {
  name: string;
  slug: string;
}

export interface LeetCodeTagOptionDto {
  name: string;
  slug: string;
  questionCount: number;
}

export interface LeetCodeDifficultyCountsDto {
  low: number;
  medium: number;
  high: number;
  total: number;
}

export interface LeetCodeCatalogSyncStatusDto {
  catalogCount: number;
  remoteTotal: number;
  latestFrontendId: string | null;
  lastCheckedAt: string | null;
  lastSyncedAt: string | null;
  isStale: boolean;
}

export interface LeetCodeCatalogSyncResultDto {
  synced: boolean;
  reason: 'up_to_date' | 'updated' | 'forced' | 'fresh_cache';
  upsertedCount: number;
  status: LeetCodeCatalogSyncStatusDto;
}

export interface LeetCodeCatalogQuestionDto {
  frontendQuestionId: string;
  title: string;
  titleSlug: string;
  difficulty: LeetCodeDifficulty;
  track: LeetCodeTrack;
  topicTags: LeetCodeTagDto[];
  acRate: number | null;
  isPaidOnly: boolean;
  inLeetBoard: boolean;
  boardQuestionId: string | null;
  boardStatus: LeetCodeStatus | null;
  isDailyTask: boolean;
}

export interface LeetCodeActiveQuestionSummaryDto {
  id: string;
  frontendQuestionId: string | null;
  title: string;
  titleSlug: string;
  status: LeetCodeStatus;
  assignedDate: string;
  delayDays: number;
  urgency: LeetCodeUrgency;
}

export interface LeetCodeSearchResponseDto {
  items: LeetCodeCatalogQuestionDto[];
  total: number;
  page: number;
  limit: number;
  syncStatus: LeetCodeCatalogSyncStatusDto;
  activeUnsolvedQuestion: LeetCodeActiveQuestionSummaryDto | null;
}

export interface LeetCodeQuestionDto {
  id: string;
  frontendQuestionId: string | null;
  title: string;
  titleSlug: string;
  difficulty: LeetCodeDifficulty;
  track: LeetCodeTrack;
  topicTags: LeetCodeTagDto[];
  acRate: number | null;
  isPaidOnly: boolean;
  status: LeetCodeStatus;
  dailyTaskDate: string | null;
  isDailyTaskToday: boolean;
  assignedDate: string;
  delayDays: number;
  urgency: LeetCodeUrgency;
  solvedAt: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LeetCodeDashboardDto {
  jsSolved: LeetCodeDifficultyCountsDto;
  sqlSolved: LeetCodeDifficultyCountsDto;
  totalInBoard: number;
  dailyTasks: LeetCodeQuestionDto[];
  syncStatus: LeetCodeCatalogSyncStatusDto;
}

export interface SaveLeetCodeQuestionInput {
  titleSlug: string;
  frontendQuestionId?: string | null;
  title?: string;
  difficulty?: LeetCodeDifficulty;
  track?: LeetCodeTrack;
  topicTags?: LeetCodeTagDto[];
  acRate?: number | null;
  isPaidOnly?: boolean;
  status?: LeetCodeStatus;
  setForToday?: boolean;
  notes?: string | null;
}

export interface UpdateLeetCodeQuestionInput {
  status?: LeetCodeStatus;
  track?: LeetCodeTrack;
  setForToday?: boolean;
  notes?: string | null;
}

export interface SyncLeetCodeCatalogInput {
  force?: boolean;
}

export interface ImportSolvedLeetCodeItemInput {
  titleSlug: string;
  frontendQuestionId: string;
  title: string;
  difficulty: LeetCodeDifficulty;
  track: LeetCodeTrack;
  solvedAt: string;
}

export interface ImportSolvedLeetCodeQuestionsInput {
  items: ImportSolvedLeetCodeItemInput[];
}

export interface ImportSolvedLeetCodeQuestionsResultDto {
  importedCount: number;
  unmatchedItems: string[];
}
