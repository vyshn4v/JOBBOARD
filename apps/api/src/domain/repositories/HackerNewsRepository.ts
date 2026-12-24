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
}

export interface HackerNewsRepository {
  getFrontPage(): Promise<HackerNewsStory[]>;
  getPendingDigestStories(): Promise<HackerNewsStory[]>;
  replaceFrontPage(stories: ParsedHackerNewsStory[], syncedAt: Date): Promise<void>;
  markStoriesEmailed(hnIds: string[], emailedAt: Date): Promise<void>;
  getDigestState(): Promise<HackerNewsDigestState>;
  updateDigestState(patch: UpdateHackerNewsDigestStateParams): Promise<void>;
}
