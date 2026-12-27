import type { PaginatedResponseDto, PaginationParams } from '@jobboard/shared';
import type {
  HackerNewsDigestState,
  HackerNewsStory,
  ParsedHackerNewsStory
} from '../entities/HackerNews.js';

export type HackerNewsDigestFilter = 'ALL' | 'UNREAD' | 'READ' | 'NEW' | 'EMAILED';
export type HackerNewsSort = 'rank' | 'points' | 'comments';

export interface HackerNewsListFilters {
  query?: string | undefined;
  digest?: HackerNewsDigestFilter | undefined;
  sort?: HackerNewsSort | undefined;
}

export interface UpdateHackerNewsDigestStateParams {
  lastSyncedAt?: Date | undefined;
  lastEmailedAt?: Date | undefined;
  lastDigestDate?: string | null | undefined;
  lastRunError?: string | null | undefined;
  lastSyncError?: string | null | undefined;
}

export interface HackerNewsRepository {
  getFrontPage(limit?: number): Promise<HackerNewsStory[]>;
  listStoriesPage(
    filters: HackerNewsListFilters,
    pagination: PaginationParams
  ): Promise<PaginatedResponseDto<HackerNewsStory>>;
  getPendingDigestStories(limit: number): Promise<HackerNewsStory[]>;
  findExistingIds(hnIds: string[]): Promise<Set<string>>;
  upsertStories(
    stories: ParsedHackerNewsStory[],
    syncedAt: Date,
    replaceFrontPageFlags: boolean
  ): Promise<void>;
  markStoriesEmailed(hnIds: string[], emailedAt: Date): Promise<void>;
  markStoriesRead(hnIds: string[], readAt: Date): Promise<number>;
  markStoryUnread(hnId: string): Promise<number>;
  markAllRead(readAt: Date): Promise<number>;
  getDigestState(): Promise<HackerNewsDigestState>;
  updateDigestState(patch: UpdateHackerNewsDigestStateParams): Promise<void>;
}
