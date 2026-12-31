import type {
  HackerNewsDigestStatusDto,
  HackerNewsEmailPreviewDto,
  HackerNewsFeedResponseDto,
  HackerNewsReadUpdateResultDto,
  HackerNewsSendDigestResultDto,
  HackerNewsStoryDto,
  HackerNewsSyncResultDto
} from '@jobboard/shared';
import type {
  HackerNewsDigestState,
  HackerNewsStory,
  ParsedHackerNewsStory
} from '../../../domain/entities/HackerNews.js';
import { DomainError } from '../../../domain/errors/DomainError.js';
import type {
  HackerNewsDigestFilter,
  HackerNewsRepository,
  HackerNewsSort
} from '../../../domain/repositories/HackerNewsRepository.js';
import type { EmailSenderPort } from '../../../domain/services/EmailSenderPort.js';
import type { HackerNewsFeedPort } from '../../../domain/services/HackerNewsFeedPort.js';
import {
  normalizeOptionalText,
  parseOptionalPagination
} from '../../validation/inputValidators.js';
import {
  buildHackerNewsItemUrl,
  HN_NEWEST_URL,
  renderHackerNewsEmail
} from './hackerNewsEmailTemplate.js';

export interface HackerNewsScheduleConfig {
  digestEnabled: boolean;
  recipientEmail: string;
  hour: number;
  minute: number;
  timeZone: string;
  syncIntervalMinutes?: number | undefined;
  maxSyncPages?: number | undefined;
  emailLimit?: number | undefined;
  portalUrl?: string | undefined;
}

export interface LocalDateTimeParts {
  dateKey: string;
  hour: number;
  minute: number;
  displayDate: string;
}

const DEFAULT_SYNC_INTERVAL_MINUTES = 30;
const DEFAULT_MAX_SYNC_PAGES = 3;
const DEFAULT_EMAIL_LIMIT = 30;
const DEFAULT_PAGE_DELAY_MS = 250;
const DEFAULT_ID_BATCH_SIZE = 30;
const SYNC_JITTER_GRACE_MS = 60_000;
const MAX_READ_BATCH_SIZE = 300;
const HN_ID_PATTERN = /^\d+$/;

function padTwo(value: number): string {
  return String(value).padStart(2, '0');
}

function getSyncIntervalMinutes(config: HackerNewsScheduleConfig): number {
  return Math.max(5, config.syncIntervalMinutes ?? DEFAULT_SYNC_INTERVAL_MINUTES);
}

function getMaxSyncPages(config: HackerNewsScheduleConfig): number {
  return Math.max(1, config.maxSyncPages ?? DEFAULT_MAX_SYNC_PAGES);
}

function getEmailLimit(config: HackerNewsScheduleConfig): number {
  return Math.max(1, config.emailLimit ?? DEFAULT_EMAIL_LIMIT);
}

export function formatScheduleTime(hour: number, minute: number): string {
  return `${padTwo(hour)}:${padTwo(minute)}`;
}

export function getLocalDateTimeParts(date: Date, timeZone: string): LocalDateTimeParts {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  });
  const parts = formatter.formatToParts(date);
  const lookup = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? '00';

  const year = lookup('year');
  const month = lookup('month');
  const day = lookup('day');
  const rawHour = Number.parseInt(lookup('hour'), 10);
  const rawMinute = Number.parseInt(lookup('minute'), 10);
  const hour = Number.isNaN(rawHour) ? 0 : rawHour === 24 ? 0 : rawHour;
  const minute = Number.isNaN(rawMinute) ? 0 : rawMinute;

  const displayDate = new Intl.DateTimeFormat('en-IN', {
    timeZone,
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).format(date);

  return {
    dateKey: `${year}-${month}-${day}`,
    hour,
    minute,
    displayDate
  };
}

function mapStoryToDto(story: HackerNewsStory): HackerNewsStoryDto {
  return {
    hnId: story.hnId,
    rank: story.rank,
    title: story.title,
    url: story.url,
    domain: story.domain,
    points: story.points,
    author: story.author,
    postedAt: story.postedAt ? story.postedAt.toISOString() : null,
    ageText: story.ageText,
    commentsCount: story.commentsCount,
    commentsUrl: buildHackerNewsItemUrl(story.hnId),
    isNew: story.emailedAt === null,
    isRead: story.readAt !== null,
    readAt: story.readAt ? story.readAt.toISOString() : null,
    firstSeenAt: story.firstSeenAt.toISOString(),
    lastSeenAt: story.lastSeenAt.toISOString(),
    emailedAt: story.emailedAt ? story.emailedAt.toISOString() : null
  };
}

function mapStatusToDto(
  state: HackerNewsDigestState,
  config: HackerNewsScheduleConfig,
  emailConfigured: boolean
): HackerNewsDigestStatusDto {
  return {
    emailConfigured,
    digestEnabled: config.digestEnabled,
    recipientEmail: config.recipientEmail,
    scheduleTime: formatScheduleTime(config.hour, config.minute),
    scheduleTimezone: config.timeZone,
    syncIntervalMinutes: getSyncIntervalMinutes(config),
    emailLimit: getEmailLimit(config),
    lastSyncedAt: state.lastSyncedAt ? state.lastSyncedAt.toISOString() : null,
    lastEmailedAt: state.lastEmailedAt ? state.lastEmailedAt.toISOString() : null,
    newCount: state.newCount,
    unreadCount: state.unreadCount,
    totalTracked: state.totalTracked,
    lastRunError: state.lastRunError,
    lastSyncError: state.lastSyncError
  };
}

function defaultSleep(ms: number): Promise<void> {
  if (ms <= 0) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    timer.unref();
  });
}

export interface GetHackerNewsFeedQuery {
  query?: string | undefined;
  digest?: string | undefined;
  sort?: string | undefined;
  page?: string | undefined;
  limit?: string | undefined;
}

function normalizeHnDigestFilter(raw: string | undefined): HackerNewsDigestFilter | undefined {
  const value = normalizeOptionalText(raw)?.toUpperCase();
  if (!value || value === 'ALL') {
    return undefined;
  }
  if (value === 'UNREAD' || value === 'READ' || value === 'NEW' || value === 'EMAILED') {
    return value;
  }
  throw new DomainError('VALIDATION', 'digest must be one of: ALL, UNREAD, READ, NEW, EMAILED.');
}

function normalizeHnSort(raw: string | undefined): HackerNewsSort | undefined {
  const value = normalizeOptionalText(raw);
  if (!value) {
    return undefined;
  }
  if (value === 'rank' || value === 'points' || value === 'comments') {
    return value;
  }
  throw new DomainError('VALIDATION', 'sort must be one of: rank, points, comments.');
}

export class GetHackerNewsFeedUseCase {
  constructor(
    private readonly repository: HackerNewsRepository,
    private readonly emailSender: EmailSenderPort,
    private readonly config: HackerNewsScheduleConfig
  ) {}

  async execute(rawQuery?: GetHackerNewsFeedQuery): Promise<HackerNewsFeedResponseDto> {
    const query = normalizeOptionalText(rawQuery?.query) ?? undefined;
    const digest = normalizeHnDigestFilter(rawQuery?.digest);
    const sort = normalizeHnSort(rawQuery?.sort);
    const pagination = parseOptionalPagination(rawQuery?.page, rawQuery?.limit);
    const hasFilterOrPagination =
      pagination !== undefined || query !== undefined || digest !== undefined || sort !== undefined;

    if (hasFilterOrPagination) {
      const effectivePagination = pagination ?? { page: 1, limit: 10 };
      const [pageData, state] = await Promise.all([
        this.repository.listStoriesPage({ query, digest, sort }, effectivePagination),
        this.repository.getDigestState()
      ]);

      return {
        stories: pageData.items.map(mapStoryToDto),
        status: mapStatusToDto(state, this.config, this.emailSender.isConfigured()),
        total: pageData.total,
        page: pageData.page,
        limit: pageData.limit,
        totalPages: pageData.totalPages
      };
    }

    const [stories, state] = await Promise.all([
      this.repository.getFrontPage(),
      this.repository.getDigestState()
    ]);

    return {
      stories: stories.map(mapStoryToDto),
      status: mapStatusToDto(state, this.config, this.emailSender.isConfigured())
    };
  }
}

export class SyncHackerNewsUseCase {
  constructor(
    private readonly repository: HackerNewsRepository,
    private readonly feedClient: HackerNewsFeedPort,
    private readonly emailSender: EmailSenderPort,
    private readonly config: HackerNewsScheduleConfig,
    private readonly nowFn: () => Date = () => new Date(),
    private readonly sleepFn: (ms: number) => Promise<void> = defaultSleep,
    private readonly pageDelayMs: number = DEFAULT_PAGE_DELAY_MS
  ) {}

  async execute(): Promise<HackerNewsSyncResultDto> {
    const syncedAt = this.nowFn();
    let fetchedCount = 0;

    try {
      const fetchNewestIds = this.feedClient.fetchNewestIds?.bind(this.feedClient);
      const fetchStoriesByIds = this.feedClient.fetchStoriesByIds?.bind(this.feedClient);
      fetchedCount =
        fetchNewestIds && fetchStoriesByIds
          ? await this.syncFromIdFeed(syncedAt, fetchNewestIds, fetchStoriesByIds)
          : await this.syncFromPages(syncedAt);

      await this.repository.updateDigestState({
        lastSyncedAt: syncedAt,
        lastSyncError: null
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to sync Hacker News.';
      await this.repository.updateDigestState({ lastSyncError: message }).catch(() => undefined);
      throw error;
    }

    const [stories, state] = await Promise.all([
      this.repository.getFrontPage(),
      this.repository.getDigestState()
    ]);

    return {
      stories: stories.map(mapStoryToDto),
      status: mapStatusToDto(state, this.config, this.emailSender.isConfigured()),
      fetchedCount,
      newCount: state.newCount
    };
  }

  private async syncFromIdFeed(
    syncedAt: Date,
    fetchNewestIds: () => Promise<string[]>,
    fetchStoriesByIds: (ids: string[], startRank?: number) => Promise<ParsedHackerNewsStory[]>
  ): Promise<number> {
    const allIds = await fetchNewestIds();
    if (allIds.length === 0) {
      throw new DomainError('EXTERNAL_SERVICE', 'Hacker News returned no newest stories.');
    }

    const existingIds = await this.repository.findExistingIds(allIds);
    const unseenEntries = allIds
      .map((id, index) => ({ id, index }))
      .filter((entry) => !existingIds.has(entry.id));

    if (unseenEntries.length === 0) {
      const refreshIds = allIds.slice(0, Math.min(DEFAULT_ID_BATCH_SIZE, allIds.length));
      const stories = await fetchStoriesByIds(refreshIds, 1);
      if (stories.length > 0) {
        await this.repository.upsertStories(stories, syncedAt, true);
      }
      return stories.length;
    }

    const oldestFirst = unseenEntries.slice().reverse();
    let fetchedCount = 0;

    for (let offset = 0; offset < oldestFirst.length; offset += DEFAULT_ID_BATCH_SIZE) {
      if (offset > 0) {
        await this.sleepFn(this.pageDelayMs);
      }
      const batch = oldestFirst.slice(offset, offset + DEFAULT_ID_BATCH_SIZE);
      const indexById = new Map(batch.map((entry) => [entry.id, entry.index]));
      const rawStories = await fetchStoriesByIds(
        batch.map((entry) => entry.id),
        1
      );
      const stories = rawStories.map((story) => ({
        ...story,
        rank: (indexById.get(story.hnId) ?? 0) + 1
      }));
      const isTopBatch = batch.some((entry) => entry.index === 0);
      if (stories.length > 0) {
        await this.repository.upsertStories(stories, syncedAt, isTopBatch);
        fetchedCount += stories.length;
      }
    }

    return fetchedCount;
  }

  private async syncFromPages(syncedAt: Date): Promise<number> {
    const maxPages = getMaxSyncPages(this.config);
    const visitedUrls = new Set<string>();
    let currentUrl: string | null = HN_NEWEST_URL;
    let fetchedCount = 0;

    for (let pageIndex = 0; pageIndex < maxPages && currentUrl !== null; pageIndex += 1) {
      if (visitedUrls.has(currentUrl)) {
        break;
      }
      visitedUrls.add(currentUrl);

      if (pageIndex > 0) {
        await this.sleepFn(this.pageDelayMs);
      }

      const page = await this.feedClient.fetchNewestPage(currentUrl);
      if (pageIndex === 0 && page.stories.length === 0) {
        throw new DomainError('EXTERNAL_SERVICE', 'Hacker News returned no newest stories.');
      }
      if (page.stories.length === 0) {
        break;
      }

      const existingIds = await this.repository.findExistingIds(
        page.stories.map((story) => story.hnId)
      );
      await this.repository.upsertStories(page.stories, syncedAt, pageIndex === 0);
      fetchedCount += page.stories.length;

      if (page.stories.some((story) => existingIds.has(story.hnId))) {
        break;
      }

      currentUrl = page.nextPageUrl;
    }

    return fetchedCount;
  }
}

export class GetHackerNewsEmailPreviewUseCase {
  constructor(
    private readonly repository: HackerNewsRepository,
    private readonly config: HackerNewsScheduleConfig,
    private readonly nowFn: () => Date = () => new Date()
  ) {}

  async execute(requestedScope?: string): Promise<HackerNewsEmailPreviewDto> {
    const emailLimit = getEmailLimit(this.config);
    const localParts = getLocalDateTimeParts(this.nowFn(), this.config.timeZone);
    const [pending, state] = await Promise.all([
      this.repository.getPendingDigestStories(emailLimit),
      this.repository.getDigestState()
    ]);
    const useFrontPage = requestedScope === 'frontPage' || pending.length === 0;
    const scope: 'new' | 'frontPage' = useFrontPage ? 'frontPage' : 'new';
    const stories = useFrontPage
      ? (await this.repository.getFrontPage(emailLimit)).slice(0, emailLimit)
      : pending;
    const remainingCount = useFrontPage
      ? Math.max(0, state.unreadCount - stories.filter((story) => story.readAt === null).length)
      : Math.max(0, state.newCount - stories.length);
    const rendered = renderHackerNewsEmail(stories, localParts.displayDate, scope, {
      remainingCount,
      portalUrl: this.config.portalUrl
    });

    return {
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      storyCount: stories.length,
      remainingCount,
      scope,
      recipientEmail: this.config.recipientEmail
    };
  }
}

export interface SendDigestOptions {
  syncFirst?: boolean | undefined;
  force?: boolean | undefined;
  markScheduleDate?: string | undefined;
  ignoreSyncError?: boolean | undefined;
}

export class SendHackerNewsDigestUseCase {
  constructor(
    private readonly repository: HackerNewsRepository,
    private readonly syncUseCase: SyncHackerNewsUseCase,
    private readonly emailSender: EmailSenderPort,
    private readonly config: HackerNewsScheduleConfig,
    private readonly nowFn: () => Date = () => new Date()
  ) {}

  async execute(options: SendDigestOptions = {}): Promise<HackerNewsSendDigestResultDto> {
    if (options.syncFirst !== false) {
      if (options.ignoreSyncError) {
        await this.syncUseCase.execute().catch(() => undefined);
      } else {
        await this.syncUseCase.execute();
      }
    }

    const emailLimit = getEmailLimit(this.config);
    const [pending, stateBefore] = await Promise.all([
      this.repository.getPendingDigestStories(emailLimit),
      this.repository.getDigestState()
    ]);
    const useFrontPage = Boolean(options.force && pending.length === 0);
    const storiesToSend = useFrontPage
      ? (await this.repository.getFrontPage(emailLimit)).slice(0, emailLimit)
      : pending;
    const scope: 'new' | 'frontPage' = useFrontPage ? 'frontPage' : 'new';
    const remainingCount = useFrontPage
      ? Math.max(0, stateBefore.unreadCount - storiesToSend.filter((story) => story.readAt === null).length)
      : Math.max(0, stateBefore.newCount - storiesToSend.length);

    if (storiesToSend.length === 0) {
      await this.repository.updateDigestState({
        lastRunError: null,
        lastDigestDate: options.markScheduleDate
      });
      const state = await this.repository.getDigestState();
      return {
        sent: false,
        reason: 'no_new_stories',
        recipientEmail: this.config.recipientEmail,
        sentCount: 0,
        remainingCount: 0,
        status: mapStatusToDto(state, this.config, this.emailSender.isConfigured())
      };
    }

    if (!this.emailSender.isConfigured()) {
      await this.repository.updateDigestState({
        lastRunError: 'SMTP credentials are not configured.',
        lastDigestDate: options.markScheduleDate
      });
      const state = await this.repository.getDigestState();
      return {
        sent: false,
        reason: 'not_configured',
        recipientEmail: this.config.recipientEmail,
        sentCount: 0,
        remainingCount,
        status: mapStatusToDto(state, this.config, false)
      };
    }

    const now = this.nowFn();
    const localParts = getLocalDateTimeParts(now, this.config.timeZone);
    const rendered = renderHackerNewsEmail(storiesToSend, localParts.displayDate, scope, {
      remainingCount,
      portalUrl: this.config.portalUrl
    });

    try {
      await this.emailSender.sendEmail({
        to: this.config.recipientEmail,
        subject: rendered.subject,
        text: rendered.text,
        html: rendered.html
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to send digest email.';
      await this.repository.updateDigestState({ lastRunError: message });
      throw error;
    }

    const unemailedIds = storiesToSend
      .filter((story) => story.emailedAt === null)
      .map((story) => story.hnId);

    if (unemailedIds.length > 0) {
      await this.repository.markStoriesEmailed(unemailedIds, now);
    }

    await this.repository.updateDigestState({
      lastEmailedAt: now,
      lastDigestDate: options.markScheduleDate,
      lastRunError: null
    });

    const state = await this.repository.getDigestState();
    return {
      sent: true,
      reason: 'sent',
      recipientEmail: this.config.recipientEmail,
      sentCount: storiesToSend.length,
      remainingCount: scope === 'new' ? state.newCount : remainingCount,
      status: mapStatusToDto(state, this.config, true)
    };
  }
}

export class MarkHackerNewsReadUseCase {
  constructor(
    private readonly repository: HackerNewsRepository,
    private readonly emailSender: EmailSenderPort,
    private readonly config: HackerNewsScheduleConfig,
    private readonly nowFn: () => Date = () => new Date()
  ) {}

  async execute(input: { hnIds?: string[] | undefined; markAll?: boolean | undefined }): Promise<HackerNewsReadUpdateResultDto> {
    const now = this.nowFn();
    let updatedCount = 0;

    if (input.markAll === true) {
      updatedCount = await this.repository.markAllRead(now);
    } else {
      const rawIds = Array.isArray(input.hnIds) ? input.hnIds : [];
      const uniqueIds = Array.from(
        new Set(rawIds.map((id) => (typeof id === 'string' ? id.trim() : '')).filter(Boolean))
      );
      if (uniqueIds.length === 0) {
        throw new DomainError('VALIDATION', 'Provide at least one Hacker News story ID.');
      }
      if (uniqueIds.length > MAX_READ_BATCH_SIZE) {
        throw new DomainError('VALIDATION', `Cannot mark more than ${MAX_READ_BATCH_SIZE} stories at once.`);
      }
      if (uniqueIds.some((id) => !HN_ID_PATTERN.test(id))) {
        throw new DomainError('VALIDATION', 'Invalid Hacker News story ID.');
      }
      updatedCount = await this.repository.markStoriesRead(uniqueIds, now);
    }

    const state = await this.repository.getDigestState();
    return {
      updatedCount,
      status: mapStatusToDto(state, this.config, this.emailSender.isConfigured())
    };
  }
}

export class MarkHackerNewsUnreadUseCase {
  constructor(
    private readonly repository: HackerNewsRepository,
    private readonly emailSender: EmailSenderPort,
    private readonly config: HackerNewsScheduleConfig
  ) {}

  async execute(hnId: string): Promise<HackerNewsReadUpdateResultDto> {
    const trimmed = hnId.trim();
    if (!HN_ID_PATTERN.test(trimmed)) {
      throw new DomainError('VALIDATION', 'Invalid Hacker News story ID.');
    }
    const updatedCount = await this.repository.markStoryUnread(trimmed);
    const state = await this.repository.getDigestState();
    return {
      updatedCount,
      status: mapStatusToDto(state, this.config, this.emailSender.isConfigured())
    };
  }
}

export class RunScheduledHackerNewsSyncUseCase {
  constructor(
    private readonly repository: HackerNewsRepository,
    private readonly syncUseCase: SyncHackerNewsUseCase,
    private readonly config: HackerNewsScheduleConfig,
    private readonly nowFn: () => Date = () => new Date()
  ) {}

  async execute(): Promise<'skipped' | 'synced'> {
    const intervalMs = getSyncIntervalMinutes(this.config) * 60_000;
    const graceMs = Math.min(SYNC_JITTER_GRACE_MS, Math.floor(intervalMs * 0.05));
    const state = await this.repository.getDigestState();
    const nowMs = this.nowFn().getTime();

    if (state.lastSyncedAt && nowMs - state.lastSyncedAt.getTime() < intervalMs - graceMs) {
      return 'skipped';
    }

    await this.syncUseCase.execute();
    return 'synced';
  }
}

export class RunScheduledHackerNewsDigestUseCase {
  constructor(
    private readonly repository: HackerNewsRepository,
    private readonly sendDigest: SendHackerNewsDigestUseCase,
    private readonly config: HackerNewsScheduleConfig,
    private readonly nowFn: () => Date = () => new Date()
  ) {}

  async execute(): Promise<'skipped' | 'sent' | 'no_new_stories' | 'not_configured'> {
    if (!this.config.digestEnabled) {
      return 'skipped';
    }

    const localParts = getLocalDateTimeParts(this.nowFn(), this.config.timeZone);
    const currentMinutes = localParts.hour * 60 + localParts.minute;
    const targetMinutes = this.config.hour * 60 + this.config.minute;

    if (currentMinutes < targetMinutes) {
      return 'skipped';
    }

    const state = await this.repository.getDigestState();
    if (state.lastDigestDate === localParts.dateKey) {
      return 'skipped';
    }

    const recentlySynced =
      state.lastSyncedAt !== null &&
      this.nowFn().getTime() - state.lastSyncedAt.getTime() < 5 * 60_000;

    const result = await this.sendDigest.execute({
      syncFirst: !recentlySynced,
      force: false,
      markScheduleDate: localParts.dateKey,
      ignoreSyncError: true
    });
    return result.reason;
  }
}
