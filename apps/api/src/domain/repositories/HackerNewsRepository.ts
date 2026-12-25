import type {
  HackerNewsDigestState,
  HackerNewsStory,
  ParsedHackerNewsStory
} from '../entities/HackerNews.js';

export interface UpdateHackerNewsDigestStateParams {
  lastSyncedAt?: Date | undefined;
  lastEmailedAt?: Date | undefined;
  lastDigestDate?: string | null | undefined;
  lastRunError?: string | null | undefined;
  lastSyncError?: string | null | undefined;
}

export interface HackerNewsRepository {
  getFrontPage(limit?: number): Promise<HackerNewsStory[]>;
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
