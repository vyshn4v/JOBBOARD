import type {
  ImportSolvedLeetCodeItemInput,
  ImportSolvedLeetCodeQuestionsResultDto,
  LeetCodeCatalogSyncResultDto,
  LeetCodeDashboardDto,
  LeetCodeDifficulty,
  LeetCodeQuestionDto,
  LeetCodeSearchResponseDto,
  LeetCodeStatus,
  LeetCodeTagOptionDto,
  LeetCodeTrack,
  PaginatedResponseDto,
  SaveLeetCodeQuestionInput,
  UpdateLeetCodeQuestionInput
} from '../types/index.js';
import { apiRequest } from './client.js';

export type LeetCodeBoardSort = 'recent' | 'solved' | 'difficulty' | 'title';

export function fetchLeetCodeDashboard(signal?: AbortSignal): Promise<LeetCodeDashboardDto> {
  return apiRequest<LeetCodeDashboardDto>(
    '/api/leetcode/dashboard',
    signal ? { signal } : {}
  );
}

export function fetchLeetCodeTags(signal?: AbortSignal): Promise<LeetCodeTagOptionDto[]> {
  return apiRequest<LeetCodeTagOptionDto[]>(
    '/api/leetcode/tags',
    signal ? { signal } : {}
  );
}

export function searchLeetCodeCatalog(
  filters?: {
    query?: string;
    difficulty?: LeetCodeDifficulty | 'ALL';
    track?: LeetCodeTrack | 'ALL';
    tag?: string;
    page?: number;
    limit?: number;
  },
  signal?: AbortSignal
): Promise<LeetCodeSearchResponseDto> {
  const params = new URLSearchParams();
  if (filters?.query && filters.query.trim().length > 0) {
    params.set('q', filters.query.trim());
  }
  if (filters?.difficulty && filters.difficulty !== 'ALL') {
    params.set('difficulty', filters.difficulty);
  }
  if (filters?.track && filters.track !== 'ALL') {
    params.set('track', filters.track);
  }
  if (filters?.tag && filters.tag.trim().length > 0) {
    params.set('tag', filters.tag.trim());
  }
  if (filters?.page && filters.page > 0) {
    params.set('page', String(filters.page));
  }
  if (filters?.limit && filters.limit > 0) {
    params.set('limit', String(filters.limit));
  }
  const suffix = params.toString() ? `?${params.toString()}` : '';
  return apiRequest<LeetCodeSearchResponseDto>(
    `/api/leetcode/search${suffix}`,
    signal ? { signal } : {}
  );
}

export function syncLeetCodeCatalog(force = false): Promise<LeetCodeCatalogSyncResultDto> {
  return apiRequest<LeetCodeCatalogSyncResultDto>('/api/leetcode/sync', {
    method: 'POST',
    body: { force }
  });
}

export interface LeetCodeBoardQueryParams {
  query?: string;
  difficulty?: LeetCodeDifficulty | 'ALL';
  track?: LeetCodeTrack | 'ALL';
  status?: LeetCodeStatus | 'ALL';
  sort?: LeetCodeBoardSort;
  page?: number;
  limit?: number;
}

function buildBoardQueryString(filters?: LeetCodeBoardQueryParams): string {
  const params = new URLSearchParams();
  if (filters?.query && filters.query.trim().length > 0) {
    params.set('q', filters.query.trim());
  }
  if (filters?.difficulty && filters.difficulty !== 'ALL') {
    params.set('difficulty', filters.difficulty);
  }
  if (filters?.track && filters.track !== 'ALL') {
    params.set('track', filters.track);
  }
  if (filters?.status && filters.status !== 'ALL') {
    params.set('status', filters.status);
  }
  if (filters?.sort) {
    params.set('sort', filters.sort);
  }
  if (filters?.page) {
    params.set('page', String(filters.page));
  }
  if (filters?.limit) {
    params.set('limit', String(filters.limit));
  }
  return params.toString() ? `?${params.toString()}` : '';
}

export function fetchLeetCodeBoard(
  filters?: LeetCodeBoardQueryParams,
  signal?: AbortSignal
): Promise<LeetCodeQuestionDto[]> {
  return apiRequest<LeetCodeQuestionDto[]>(
    `/api/leetcode/questions${buildBoardQueryString(filters)}`,
    signal ? { signal } : {}
  );
}

export function fetchLeetCodeBoardPage(
  filters: LeetCodeBoardQueryParams & { page: number; limit: number },
  signal?: AbortSignal
): Promise<PaginatedResponseDto<LeetCodeQuestionDto>> {
  return apiRequest<PaginatedResponseDto<LeetCodeQuestionDto>>(
    `/api/leetcode/questions${buildBoardQueryString(filters)}`,
    signal ? { signal } : {}
  );
}

export function saveLeetCodeQuestion(
  input: SaveLeetCodeQuestionInput
): Promise<LeetCodeQuestionDto> {
  return apiRequest<LeetCodeQuestionDto>('/api/leetcode/questions', {
    method: 'POST',
    body: input
  });
}

export function updateLeetCodeQuestion(
  id: string,
  input: UpdateLeetCodeQuestionInput
): Promise<LeetCodeQuestionDto> {
  return apiRequest<LeetCodeQuestionDto>(
    `/api/leetcode/questions/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: input
    }
  );
}

export function importSolvedLeetCodeBatch(
  items: ImportSolvedLeetCodeItemInput[]
): Promise<ImportSolvedLeetCodeQuestionsResultDto> {
  return apiRequest<ImportSolvedLeetCodeQuestionsResultDto>('/api/leetcode/questions/import', {
    method: 'POST',
    body: { items }
  });
}
