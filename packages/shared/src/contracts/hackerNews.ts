export interface HackerNewsStoryDto {
  hnId: string;
  rank: number;
  title: string;
  url: string;
  domain: string | null;
  points: number | null;
  author: string | null;
  postedAt: string | null;
  ageText: string | null;
  commentsCount: number | null;
  commentsUrl: string;
  isNew: boolean;
  isRead: boolean;
  readAt: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  emailedAt: string | null;
}

export interface HackerNewsDigestStatusDto {
  emailConfigured: boolean;
  digestEnabled: boolean;
  recipientEmail: string;
  scheduleTime: string;
  scheduleTimezone: string;
  syncIntervalMinutes: number;
  emailLimit: number;
  lastSyncedAt: string | null;
  lastEmailedAt: string | null;
  newCount: number;
  unreadCount: number;
  totalTracked: number;
  lastRunError: string | null;
  lastSyncError: string | null;
}

export interface HackerNewsFeedResponseDto {
  stories: HackerNewsStoryDto[];
  status: HackerNewsDigestStatusDto;
  total?: number | undefined;
  page?: number | undefined;
  limit?: number | undefined;
  totalPages?: number | undefined;
}

export interface HackerNewsSyncResultDto {
  stories: HackerNewsStoryDto[];
  status: HackerNewsDigestStatusDto;
  fetchedCount: number;
  newCount: number;
}

export interface HackerNewsEmailPreviewDto {
  subject: string;
  html: string;
  text: string;
  storyCount: number;
  remainingCount: number;
  scope: 'new' | 'frontPage';
  recipientEmail: string;
}

export interface HackerNewsSendDigestResultDto {
  sent: boolean;
  reason: 'sent' | 'no_new_stories' | 'not_configured';
  recipientEmail: string;
  sentCount: number;
  remainingCount: number;
  status: HackerNewsDigestStatusDto;
}

export interface HackerNewsReadUpdateResultDto {
  updatedCount: number;
  status: HackerNewsDigestStatusDto;
}
