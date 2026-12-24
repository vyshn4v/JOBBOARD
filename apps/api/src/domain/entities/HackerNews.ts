export interface ParsedHackerNewsStory {
  hnId: string;
  rank: number;
  title: string;
  url: string;
  domain: string | null;
  points: number | null;
  author: string | null;
  postedAt: Date | null;
  ageText: string | null;
  commentsCount: number | null;
}

export interface HackerNewsStory extends ParsedHackerNewsStory {
  onFrontPage: boolean;
  firstSeenAt: Date;
  lastSeenAt: Date;
  emailedAt: Date | null;
}

export interface HackerNewsDigestState {
  lastSyncedAt: Date | null;
  lastEmailedAt: Date | null;
  lastDigestDate: string | null;
  lastRunError: string | null;
  newCount: number;
  totalTracked: number;
}
