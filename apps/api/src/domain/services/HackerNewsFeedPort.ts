import type { HackerNewsPageResult, ParsedHackerNewsStory } from '../entities/HackerNews.js';

export interface HackerNewsFeedPort {
  fetchFrontPage(): Promise<ParsedHackerNewsStory[]>;
  fetchNewestPage(url?: string): Promise<HackerNewsPageResult>;
  fetchNewestIds?(): Promise<string[]>;
  fetchStoriesByIds?(ids: string[], startRank?: number): Promise<ParsedHackerNewsStory[]>;
}
