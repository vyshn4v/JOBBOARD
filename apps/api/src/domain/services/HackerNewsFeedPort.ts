import type { ParsedHackerNewsStory } from '../entities/HackerNews.js';

export interface HackerNewsFeedPort {
  fetchFrontPage(): Promise<ParsedHackerNewsStory[]>;
}
