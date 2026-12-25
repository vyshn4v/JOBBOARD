import type { HackerNewsPageResult, ParsedHackerNewsStory } from '../entities/HackerNews.js';

export interface HackerNewsFeedPort {
  fetchFrontPage(): Promise<ParsedHackerNewsStory[]>;
  fetchNewestPage(url?: string): Promise<HackerNewsPageResult>;
}
