import type {
  HackerNewsDigestStatusDto,
  HackerNewsEmailPreviewDto,
  HackerNewsFeedResponseDto,
  HackerNewsSendDigestResultDto,
  HackerNewsStoryDto,
  HackerNewsSyncResultDto
} from '@jobboard/shared';
import type {
  HackerNewsDigestState,
  HackerNewsStory
} from '../../../domain/entities/HackerNews.js';
import { DomainError } from '../../../domain/errors/DomainError.js';
import type { HackerNewsRepository } from '../../../domain/repositories/HackerNewsRepository.js';
import type { EmailSenderPort } from '../../../domain/services/EmailSenderPort.js';
import type { HackerNewsFeedPort } from '../../../domain/services/HackerNewsFeedPort.js';
import { buildHackerNewsItemUrl, renderHackerNewsEmail } from './hackerNewsEmailTemplate.js';

export interface HackerNewsScheduleConfig {
  digestEnabled: boolean;
  recipientEmail: string;
  hour: number;
  minute: number;
  timeZone: string;
}

export interface LocalDateTimeParts {
  dateKey: string;
  hour: number;
  minute: number;
  displayDate: string;
}

function padTwo(value: number): string {
  return String(value).padStart(2, '0');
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
    lastSyncedAt: state.lastSyncedAt ? state.lastSyncedAt.toISOString() : null,
    lastEmailedAt: state.lastEmailedAt ? state.lastEmailedAt.toISOString() : null,
    newCount: state.newCount,
    totalTracked: state.totalTracked,
    lastRunError: state.lastRunError
  };
}

export class GetHackerNewsFeedUseCase {
  constructor(
    private readonly repository: HackerNewsRepository,
    private readonly emailSender: EmailSenderPort,
    private readonly config: HackerNewsScheduleConfig
  ) {}

  async execute(): Promise<HackerNewsFeedResponseDto> {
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
    private readonly nowFn: () => Date = () => new Date()
  ) {}

  async execute(): Promise<HackerNewsSyncResultDto> {
    const fetched = await this.feedClient.fetchFrontPage();
    if (fetched.length === 0) {
      throw new DomainError('EXTERNAL_SERVICE', 'Hacker News returned no newest stories.');
    }

    await this.repository.replaceFrontPage(fetched, this.nowFn());

    const [stories, state] = await Promise.all([
      this.repository.getFrontPage(),
      this.repository.getDigestState()
    ]);

    return {
      stories: stories.map(mapStoryToDto),
      status: mapStatusToDto(state, this.config, this.emailSender.isConfigured()),
      fetchedCount: fetched.length,
      newCount: state.newCount
    };
  }
}

export class GetHackerNewsEmailPreviewUseCase {
  constructor(
    private readonly repository: HackerNewsRepository,
    private readonly config: HackerNewsScheduleConfig,
    private readonly nowFn: () => Date = () => new Date()
  ) {}

  async execute(requestedScope?: string): Promise<HackerNewsEmailPreviewDto> {
    const localParts = getLocalDateTimeParts(this.nowFn(), this.config.timeZone);
    const pending = await this.repository.getPendingDigestStories();
    const useFrontPage = requestedScope === 'frontPage' || pending.length === 0;
    const scope: 'new' | 'frontPage' = useFrontPage ? 'frontPage' : 'new';
    const stories = useFrontPage ? await this.repository.getFrontPage() : pending;
    const rendered = renderHackerNewsEmail(stories, localParts.displayDate, scope);

    return {
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      storyCount: stories.length,
      scope,
      recipientEmail: this.config.recipientEmail
    };
  }
}

export interface SendDigestOptions {
  syncFirst?: boolean | undefined;
  force?: boolean | undefined;
  markScheduleDate?: string | undefined;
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
      await this.syncUseCase.execute();
    }

    const pending = await this.repository.getPendingDigestStories();
    const storiesToSend =
      options.force && pending.length === 0
        ? await this.repository.getFrontPage()
        : pending;
    const scope: 'new' | 'frontPage' =
      options.force && pending.length === 0 ? 'frontPage' : 'new';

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
        status: mapStatusToDto(state, this.config, false)
      };
    }

    const now = this.nowFn();
    const localParts = getLocalDateTimeParts(now, this.config.timeZone);
    const rendered = renderHackerNewsEmail(storiesToSend, localParts.displayDate, scope);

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
      status: mapStatusToDto(state, this.config, true)
    };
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

    const result = await this.sendDigest.execute({
      syncFirst: true,
      force: false,
      markScheduleDate: localParts.dateKey
    });
    return result.reason;
  }
}
