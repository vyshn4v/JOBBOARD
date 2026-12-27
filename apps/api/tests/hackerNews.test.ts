import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import type {
  HackerNewsEmailPreviewDto,
  HackerNewsFeedResponseDto,
  HackerNewsReadUpdateResultDto,
  HackerNewsSendDigestResultDto,
  HackerNewsSyncResultDto
} from '@jobboard/shared';
import {
  getLocalDateTimeParts,
  RunScheduledHackerNewsDigestUseCase,
  RunScheduledHackerNewsSyncUseCase,
  SendHackerNewsDigestUseCase,
  SyncHackerNewsUseCase,
  type HackerNewsScheduleConfig
} from '../src/application/useCases/hackerNews/HackerNewsUseCases.js';
import { renderHackerNewsEmail } from '../src/application/useCases/hackerNews/hackerNewsEmailTemplate.js';
import type { AuthSession } from '../src/domain/entities/AuthSession.js';
import type {
  HackerNewsDigestState,
  HackerNewsStory,
  ParsedHackerNewsStory
} from '../src/domain/entities/HackerNews.js';
import type { User } from '../src/domain/entities/User.js';
import type { AuthSessionRepository } from '../src/domain/repositories/AuthSessionRepository.js';
import type {
  HackerNewsRepository,
  UpdateHackerNewsDigestStateParams
} from '../src/domain/repositories/HackerNewsRepository.js';
import type { UserRepository } from '../src/domain/repositories/UserRepository.js';
import type { EmailMessage, EmailSenderPort } from '../src/domain/services/EmailSenderPort.js';
import type { HackerNewsFeedPort } from '../src/domain/services/HackerNewsFeedPort.js';
import type { AppEnv } from '../src/infrastructure/config/env.js';
import {
  buildMimeMessage,
  SmtpEmailClient,
  type SmtpSocketLike
} from '../src/infrastructure/email/SmtpEmailClient.js';
import {
  HackerNewsHtmlClient,
  parseHackerNewsFrontPageHtml,
  parseHackerNewsNextPageUrl
} from '../src/infrastructure/hackerNews/HackerNewsHtmlClient.js';
import { HackerNewsScheduler } from '../src/infrastructure/hackerNews/HackerNewsScheduler.js';
import { AesGcmCipher } from '../src/infrastructure/security/AesGcmCipher.js';
import { CookieSigner } from '../src/infrastructure/security/CookieSigner.js';
import { createAppServer } from '../src/interfaces/http/server.js';

function createInMemoryHackerNewsRepo(): HackerNewsRepository {
  const stories = new Map<string, HackerNewsStory>();
  let lastSyncedAt: Date | null = null;
  let lastEmailedAt: Date | null = null;
  let lastDigestDate: string | null = null;
  let lastRunError: string | null = null;
  let lastSyncError: string | null = null;

  const sortStories = (items: HackerNewsStory[]) =>
    items.sort((a, b) => {
      const aTime = a.postedAt ? a.postedAt.getTime() : 0;
      const bTime = b.postedAt ? b.postedAt.getTime() : 0;
      return bTime - aTime || b.firstSeenAt.getTime() - a.firstSeenAt.getTime() || a.rank - b.rank;
    });

  return {
    async getFrontPage(limit = 300) {
      return sortStories(Array.from(stories.values())).slice(0, limit);
    },
    async listStoriesPage(filters, pagination) {
      let filtered = Array.from(stories.values());
      if (filters.digest === 'UNREAD') {
        filtered = filtered.filter((story) => story.readAt === null);
      } else if (filters.digest === 'READ') {
        filtered = filtered.filter((story) => story.readAt !== null);
      } else if (filters.digest === 'NEW') {
        filtered = filtered.filter((story) => story.emailedAt === null);
      } else if (filters.digest === 'EMAILED') {
        filtered = filtered.filter((story) => story.emailedAt !== null);
      }
      if (filters.query) {
        const q = filters.query.toLowerCase();
        filtered = filtered.filter((story) =>
          [story.title, story.domain ?? '', story.author ?? ''].join(' ').toLowerCase().includes(q)
        );
      }
      if (filters.sort === 'points') {
        filtered.sort((a, b) => (b.points ?? -1) - (a.points ?? -1) || a.rank - b.rank);
      } else if (filters.sort === 'comments') {
        filtered.sort(
          (a, b) => (b.commentsCount ?? -1) - (a.commentsCount ?? -1) || a.rank - b.rank
        );
      } else {
        sortStories(filtered);
      }
      const total = filtered.length;
      const totalPages = Math.max(1, Math.ceil(total / pagination.limit));
      const page = Math.min(Math.max(1, pagination.page), totalPages);
      const start = (page - 1) * pagination.limit;
      return {
        items: filtered.slice(start, start + pagination.limit),
        total,
        page,
        limit: pagination.limit,
        totalPages
      };
    },
    async getPendingDigestStories(limit) {
      return sortStories(
        Array.from(stories.values()).filter((story) => story.emailedAt === null)
      ).slice(0, limit);
    },
    async findExistingIds(hnIds: string[]) {
      return new Set(hnIds.filter((id) => stories.has(id)));
    },
    async upsertStories(
      incoming: ParsedHackerNewsStory[],
      syncedAt: Date,
      replaceFrontPageFlags: boolean
    ) {
      if (replaceFrontPageFlags) {
        for (const story of stories.values()) {
          story.onFrontPage = false;
        }
      }
      for (const item of incoming) {
        const existing = stories.get(item.hnId);
        if (existing) {
          if (replaceFrontPageFlags) {
            existing.rank = item.rank;
          }
          existing.title = item.title;
          existing.url = item.url;
          existing.domain = item.domain;
          existing.points = item.points;
          existing.author = item.author;
          existing.postedAt = item.postedAt ?? existing.postedAt;
          existing.ageText = item.ageText;
          existing.commentsCount = item.commentsCount;
          existing.onFrontPage = replaceFrontPageFlags || existing.onFrontPage;
          existing.lastSeenAt = syncedAt;
        } else {
          stories.set(item.hnId, {
            ...item,
            onFrontPage: replaceFrontPageFlags,
            firstSeenAt: syncedAt,
            lastSeenAt: syncedAt,
            emailedAt: null,
            readAt: null
          });
        }
      }
      if (replaceFrontPageFlags) {
        lastSyncedAt = syncedAt;
      }
    },
    async markStoriesEmailed(hnIds: string[], emailedAt: Date) {
      for (const hnId of hnIds) {
        const story = stories.get(hnId);
        if (story && story.emailedAt === null) {
          story.emailedAt = emailedAt;
        }
      }
    },
    async markStoriesRead(hnIds: string[], readAt: Date) {
      let count = 0;
      for (const hnId of hnIds) {
        const story = stories.get(hnId);
        if (story && story.readAt === null) {
          story.readAt = readAt;
          count += 1;
        }
      }
      return count;
    },
    async markStoryUnread(hnId: string) {
      const story = stories.get(hnId);
      if (story && story.readAt !== null) {
        story.readAt = null;
        return 1;
      }
      return 0;
    },
    async markAllRead(readAt: Date) {
      let count = 0;
      for (const story of stories.values()) {
        if (story.readAt === null) {
          story.readAt = readAt;
          count += 1;
        }
      }
      return count;
    },
    async getDigestState(): Promise<HackerNewsDigestState> {
      const all = Array.from(stories.values());
      return {
        lastSyncedAt,
        lastEmailedAt,
        lastDigestDate,
        lastRunError,
        lastSyncError,
        newCount: all.filter((story) => story.emailedAt === null).length,
        unreadCount: all.filter((story) => story.readAt === null).length,
        totalTracked: all.length
      };
    },
    async updateDigestState(patch: UpdateHackerNewsDigestStateParams) {
      if (patch.lastSyncedAt !== undefined) {
        lastSyncedAt = patch.lastSyncedAt;
      }
      if (patch.lastEmailedAt !== undefined) {
        lastEmailedAt = patch.lastEmailedAt;
      }
      if (patch.lastDigestDate !== undefined) {
        lastDigestDate = patch.lastDigestDate;
      }
      if (patch.lastRunError !== undefined) {
        lastRunError = patch.lastRunError;
      }
      if (patch.lastSyncError !== undefined) {
        lastSyncError = patch.lastSyncError;
      }
    }
  };
}

class FakeSmtpSocket extends EventEmitter implements SmtpSocketLike {
  readonly written: string[] = [];
  destroyed = false;
  paused = true;
  resumeCount = 0;
  timeoutValues: number[] = [];
  private readonly bufferedChunks: Buffer[] = [];

  constructor(private readonly onCommand: (data: string, socket: FakeSmtpSocket) => void) {
    super();
  }

  pushServerLine(line: string): void {
    const chunk = Buffer.from(`${line}\r\n`, 'utf8');
    if (this.paused) {
      this.bufferedChunks.push(chunk);
      return;
    }
    this.emit('data', chunk);
  }

  write(data: string): boolean {
    this.written.push(data);
    this.onCommand(data, this);
    return true;
  }

  end(): void {
    this.emit('close');
  }

  destroy(): void {
    this.destroyed = true;
  }

  resume(): this {
    this.paused = false;
    this.resumeCount += 1;
    while (this.bufferedChunks.length > 0 && !this.paused) {
      const chunk = this.bufferedChunks.shift();
      if (chunk) {
        this.emit('data', chunk);
      }
    }
    return this;
  }

  setTimeout(timeoutMs: number, _callback?: () => void): this {
    this.timeoutValues.push(timeoutMs);
    return this;
  }
}

test('parseHackerNewsFrontPageHtml parses standard stories, discuss, Ask HN, jobs, and blocks javascript URLs', () => {
  const sampleHtml = `
    <table id="hnmain">
      <tr class="athing submission" id="101"><td align="right" valign="top" class="title"><span class="rank">1.</span></td><td valign="top" class="votelinks"></td><td class="title"><span class="titleline"><a href="https://example.com/a?x=1&amp;y=2">&quot;Hello&quot; &amp; World&#x27;s News</a><span class="sitebit comhead"> (<a href="from?site=example.com"><span class="sitestr">example.com</span></a>)</span></span></td></tr><tr><td colspan="2"></td><td class="subtext"><span class="subline"><span class="score" id="score_101">42 points</span> by <a href="user?id=alice">alice</a> <span class="age" title="2026-12-22T01:00:00"><a href="item?id=101">2 hours ago</a></span> | <a href="item?id=101">19&nbsp;comments</a></span></td></tr>
      <tr class="athing submission" id="102"><td align="right" valign="top" class="title"><span class="rank">2.</span></td><td valign="top" class="votelinks"></td><td class="title"><span class="titleline"><a href="item?id=102">Ask HN: Favorite CLI tool?</a></span></td></tr><tr><td colspan="2"></td><td class="subtext"><span class="subline"><span class="score" id="score_102">7 points</span> by <a href="user?id=bob">bob</a> <span class="age" title="2026-12-22T01:10:00"><a href="item?id=102">1 hour ago</a></span> | <a href="item?id=102">discuss</a></span></td></tr>
      <tr class="athing submission" id="103"><td align="right" valign="top" class="title"><span class="rank">3.</span></td><td valign="top" class="votelinks"></td><td class="title"><span class="titleline"><a href="https://jobs.example.com/role">Acme (YC) Is Hiring</a><span class="sitebit comhead"> (<span class="sitestr">jobs.example.com</span>)</span></span></td></tr><tr><td colspan="2"></td><td class="subtext"><span class="age" title="2026-12-22T01:15:00"><a href="item?id=103">40 minutes ago</a></span></td></tr>
      <tr class="athing submission" id="104"><td align="right" valign="top" class="title"><span class="rank">4.</span></td><td valign="top" class="votelinks"></td><td class="title"><span class="titleline"><a href="javascript:alert(1)">Suspicious link</a></span></td></tr><tr><td colspan="2"></td><td class="subtext"><span class="age" title="2026-12-22T01:20:00"><a href="item?id=104">10 minutes ago</a></span> | <a href="item?id=104">1&nbsp;comment</a></td></tr>
    </table>
  `;

  const parsed = parseHackerNewsFrontPageHtml(sampleHtml);
  assert.equal(parsed.length, 4);

  assert.equal(parsed[0]?.hnId, '101');
  assert.equal(parsed[0]?.rank, 1);
  assert.equal(parsed[0]?.title, `"Hello" & World's News`);
  assert.equal(parsed[0]?.url, 'https://example.com/a?x=1&y=2');
  assert.equal(parsed[0]?.domain, 'example.com');
  assert.equal(parsed[0]?.points, 42);
  assert.equal(parsed[0]?.author, 'alice');
  assert.equal(parsed[0]?.postedAt?.toISOString(), '2026-12-22T01:00:00.000Z');
  assert.equal(parsed[0]?.commentsCount, 19);

  assert.equal(parsed[1]?.hnId, '102');
  assert.equal(parsed[1]?.url, 'https://news.ycombinator.com/item?id=102');
  assert.equal(parsed[1]?.domain, null);
  assert.equal(parsed[1]?.commentsCount, 0);

  assert.equal(parsed[2]?.hnId, '103');
  assert.equal(parsed[2]?.points, null);
  assert.equal(parsed[2]?.author, null);
  assert.equal(parsed[2]?.commentsCount, null);

  assert.equal(parsed[3]?.hnId, '104');
  assert.equal(parsed[3]?.url, 'https://news.ycombinator.com/item?id=104');
  assert.equal(parsed[3]?.commentsCount, 1);
});

test('HackerNewsHtmlClient fetches https://news.ycombinator.com/newest', async () => {
  let requestedUrl = '';
  const client = new HackerNewsHtmlClient(async (input) => {
    requestedUrl = String(input);
    return new Response(
      '<table id="hnmain"><tr class="athing submission" id="200"><td><span class="rank">1.</span></td><td></td><td class="title"><span class="titleline"><a href="https://example.com/new">Newest item</a></span></td></tr><tr><td colspan="2"></td><td class="subtext"><span class="age" title="2026-12-22T05:00:00"><a href="item?id=200">1 minute ago</a></span> | <a href="item?id=200">discuss</a></td></tr></table>',
      { status: 200, headers: { 'Content-Type': 'text/html' } }
    );
  });

  const stories = await client.fetchFrontPage();
  assert.equal(requestedUrl, 'https://news.ycombinator.com/newest');
  assert.equal(stories.length, 1);
  assert.equal(stories[0]?.title, 'Newest item');

  assert.equal(
    parseHackerNewsNextPageUrl(
      "<a href='newest?next=51035645&amp;n=31' class='morelink' rel='next'>More</a>"
    ),
    'https://news.ycombinator.com/newest?next=51035645&n=31'
  );
  assert.equal(
    parseHackerNewsNextPageUrl(
      '<a class="morelink" href="https://evil.example/newest?next=1&amp;n=31">More</a>'
    ),
    null
  );
});

test('renderHackerNewsEmail keeps classic HN styling, escapes untrusted HTML, and links remaining stories', () => {
  const now = new Date('2026-12-22T01:30:00.000Z');
  const rendered = renderHackerNewsEmail(
    [
      {
        hnId: '555',
        rank: 1,
        title: '<script>alert("xss")</script>',
        url: 'https://example.com/post',
        domain: 'example.com',
        points: 120,
        author: '<b>bad</b>',
        postedAt: now,
        ageText: '2 hours ago',
        commentsCount: 12,
        onFrontPage: true,
        firstSeenAt: now,
        lastSeenAt: now,
        emailedAt: null,
        readAt: null
      }
    ],
    '22 Dec 2026',
    'new',
    {
      remainingCount: 14,
      portalUrl: 'https://jobboard.vyshnavpc.com/hacker-news'
    }
  );
  assert.match(rendered.html, /View 14 more stories in JOBBOARD/);
  assert.match(rendered.html, /https:\/\/jobboard\.vyshnavpc\.com\/hacker-news/);
  assert.match(rendered.text, /View 14 more stories in JOBBOARD: https:\/\/jobboard\.vyshnavpc\.com\/hacker-news/);

  assert.match(rendered.subject, /Hacker News \(22 Dec 2026\) - 1 story \(new\)/);
  assert.match(rendered.html, /#f6f6ef/);
  assert.match(rendered.html, /#ff6600/);
  assert.match(rendered.html, /Verdana,Geneva,sans-serif/);
  assert.match(rendered.html, /https:\/\/news\.ycombinator\.com\/newest/);
  assert.match(rendered.html, /color:#ffffff;text-decoration:none;">new<\/a>/);
  assert.equal(rendered.html.includes('<script>'), false);
  assert.equal(rendered.html.includes('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;'), true);
  assert.equal(rendered.html.includes('&lt;b&gt;bad&lt;/b&gt;'), true);
  assert.match(rendered.text, /1\. <script>alert\("xss"\)<\/script> \(example\.com\)/);
});

test('getLocalDateTimeParts resolves Asia/Kolkata wall-clock time accurately', () => {
  const beforeSeven = getLocalDateTimeParts(new Date('2026-12-22T01:29:00.000Z'), 'Asia/Kolkata');
  assert.equal(beforeSeven.dateKey, '2026-12-22');
  assert.equal(beforeSeven.hour, 6);
  assert.equal(beforeSeven.minute, 59);

  const atSeven = getLocalDateTimeParts(new Date('2026-12-22T01:30:00.000Z'), 'Asia/Kolkata');
  assert.equal(atSeven.dateKey, '2026-12-22');
  assert.equal(atSeven.hour, 7);
  assert.equal(atSeven.minute, 0);
});

test('RunScheduledHackerNewsDigestUseCase sends once per morning only when new stories exist', async () => {
  const repo = createInMemoryHackerNewsRepo();
  let currentStories: ParsedHackerNewsStory[] = [
    {
      hnId: '1',
      rank: 1,
      title: 'First Story',
      url: 'https://example.com/1',
      domain: 'example.com',
      points: 50,
      author: 'alice',
      postedAt: new Date('2026-12-22T00:00:00.000Z'),
      ageText: '1 hour ago',
      commentsCount: 5
    }
  ];
  const feed: HackerNewsFeedPort = {
    fetchFrontPage: async () => currentStories,
    fetchNewestPage: async () => ({ stories: currentStories, nextPageUrl: null })
  };
  const sentEmails: EmailMessage[] = [];
  let configured = false;
  const emailSender: EmailSenderPort = {
    isConfigured: () => configured,
    sendEmail: async (message) => {
      sentEmails.push(message);
    }
  };
  const config: HackerNewsScheduleConfig = {
    digestEnabled: true,
    recipientEmail: 'vyshnavpcnaravoor@gmail.com',
    hour: 7,
    minute: 0,
    timeZone: 'Asia/Kolkata'
  };

  let clock = new Date('2026-12-22T01:25:00.000Z');
  const syncUseCase = new SyncHackerNewsUseCase(repo, feed, emailSender, config, () => clock);
  const sendUseCase = new SendHackerNewsDigestUseCase(repo, syncUseCase, emailSender, config, () => clock);
  const schedulerUseCase = new RunScheduledHackerNewsDigestUseCase(repo, sendUseCase, config, () => clock);

  assert.equal(await schedulerUseCase.execute(), 'skipped');
  assert.equal(sentEmails.length, 0);

  clock = new Date('2026-12-22T01:30:00.000Z');
  assert.equal(await schedulerUseCase.execute(), 'not_configured');
  assert.equal(sentEmails.length, 0);

  configured = true;
  clock = new Date('2026-12-23T01:30:00.000Z');
  assert.equal(await schedulerUseCase.execute(), 'sent');
  assert.equal(sentEmails.length, 1);
  assert.equal(sentEmails[0]?.to, 'vyshnavpcnaravoor@gmail.com');

  assert.equal(await schedulerUseCase.execute(), 'skipped');
  assert.equal(sentEmails.length, 1);

  clock = new Date('2026-12-24T01:30:00.000Z');
  assert.equal(await schedulerUseCase.execute(), 'no_new_stories');
  assert.equal(sentEmails.length, 1);

  currentStories = [
    ...currentStories,
    {
      hnId: '2',
      rank: 2,
      title: 'Second Story',
      url: 'https://example.com/2',
      domain: 'example.com',
      points: 99,
      author: 'bob',
      postedAt: new Date('2026-12-25T00:00:00.000Z'),
      ageText: '30 minutes ago',
      commentsCount: 8
    }
  ];
  clock = new Date('2026-12-25T01:30:00.000Z');
  assert.equal(await schedulerUseCase.execute(), 'sent');
  assert.equal(sentEmails.length, 2);
  assert.match(sentEmails[1]?.text ?? '', /Second Story/);
  assert.equal((sentEmails[1]?.text ?? '').includes('First Story'), false);
});

test('SyncHackerNewsUseCase paginates until seen ID or maxSyncPages and SendHackerNewsDigestUseCase caps email size', async () => {
  const repo = createInMemoryHackerNewsRepo();
  const requestedUrls: string[] = [];
  const makeStory = (hnId: string, rank: number, minutesAgo: number): ParsedHackerNewsStory => ({
    hnId,
    rank,
    title: `Story ${hnId}`,
    url: `https://example.com/${hnId}`,
    domain: 'example.com',
    points: 10,
    author: 'alice',
    postedAt: new Date(Date.UTC(2026, 11, 24, 1, 0) - minutesAgo * 60_000),
    ageText: `${minutesAgo} minutes ago`,
    commentsCount: 1
  });

  const pages = new Map<string, { stories: ParsedHackerNewsStory[]; nextPageUrl: string | null }>([
    [
      'https://news.ycombinator.com/newest',
      {
        stories: [makeStory('30', 1, 1), makeStory('29', 2, 2)],
        nextPageUrl: 'https://news.ycombinator.com/newest?next=29&n=3'
      }
    ],
    [
      'https://news.ycombinator.com/newest?next=29&n=3',
      {
        stories: [makeStory('28', 3, 3), makeStory('27', 4, 4)],
        nextPageUrl: 'https://news.ycombinator.com/newest?next=27&n=5'
      }
    ],
    [
      'https://news.ycombinator.com/newest?next=27&n=5',
      {
        stories: [makeStory('26', 5, 5)],
        nextPageUrl: null
      }
    ]
  ]);

  const feed: HackerNewsFeedPort = {
    fetchFrontPage: async () => pages.get('https://news.ycombinator.com/newest')?.stories ?? [],
    fetchNewestPage: async (url = 'https://news.ycombinator.com/newest') => {
      requestedUrls.push(url);
      return pages.get(url) ?? { stories: [], nextPageUrl: null };
    }
  };
  const sentEmails: EmailMessage[] = [];
  const emailSender: EmailSenderPort = {
    isConfigured: () => true,
    sendEmail: async (message) => {
      sentEmails.push(message);
    }
  };
  const config: HackerNewsScheduleConfig = {
    digestEnabled: true,
    recipientEmail: 'vyshnavpcnaravoor@gmail.com',
    hour: 7,
    minute: 0,
    timeZone: 'Asia/Kolkata',
    syncIntervalMinutes: 30,
    maxSyncPages: 2,
    emailLimit: 2,
    portalUrl: 'https://jobboard.vyshnavpc.com/hacker-news'
  };

  let clock = new Date('2026-12-24T01:30:00.000Z');
  const syncUseCase = new SyncHackerNewsUseCase(
    repo,
    feed,
    emailSender,
    config,
    () => clock,
    async () => undefined,
    0
  );
  const firstSync = await syncUseCase.execute();
  assert.deepEqual(requestedUrls, [
    'https://news.ycombinator.com/newest',
    'https://news.ycombinator.com/newest?next=29&n=3'
  ]);
  assert.equal(firstSync.fetchedCount, 4);
  assert.equal(firstSync.status.unreadCount, 4);

  requestedUrls.length = 0;
  await repo.upsertStories([makeStory('28', 3, 3)], clock, false);
  await syncUseCase.execute();
  assert.deepEqual(requestedUrls, ['https://news.ycombinator.com/newest']);

  const sendUseCase = new SendHackerNewsDigestUseCase(repo, syncUseCase, emailSender, config, () => clock);
  const digest = await sendUseCase.execute({ syncFirst: false, force: false });
  assert.equal(digest.sent, true);
  assert.equal(digest.sentCount, 2);
  assert.equal(digest.remainingCount, 2);
  assert.match(sentEmails[0]?.html ?? '', /View 2 more stories in JOBBOARD/);
  assert.equal((await repo.getDigestState()).newCount, 2);

  const failingEmailSender: EmailSenderPort = {
    isConfigured: () => true,
    sendEmail: async () => {
      throw new Error('SMTP connection timed out.');
    }
  };
  const failingSend = new SendHackerNewsDigestUseCase(
    repo,
    syncUseCase,
    failingEmailSender,
    config,
    () => clock
  );
  const logs: string[] = [];
  const scheduledSync = new RunScheduledHackerNewsSyncUseCase(repo, syncUseCase, config, () => clock);
  const scheduledDigest = new RunScheduledHackerNewsDigestUseCase(repo, failingSend, config, () => clock);
  const scheduler = new HackerNewsScheduler(scheduledDigest, scheduledSync, (line) => logs.push(line));

  clock = new Date('2026-12-24T02:05:00.000Z');
  requestedUrls.length = 0;
  await scheduler.tick();
  assert.equal(requestedUrls.length, 1);
  assert.equal(logs.some((line) => line.includes('Hacker News sync status: synced')), true);
  assert.equal(logs.some((line) => line.includes('Hacker News daily digest error: SMTP connection timed out.')), true);
  assert.equal((await repo.getDigestState()).lastSyncError, null);
  assert.equal((await repo.getDigestState()).lastRunError, 'SMTP connection timed out.');
});

test('SmtpEmailClient performs STARTTLS upgrade, AUTH LOGIN, and dot-stuffed delivery', async () => {
  let upgraded = false;
  let inDataMode = false;
  const commands: string[] = [];

  const handleCommand = (raw: string, socket: FakeSmtpSocket) => {
    if (inDataMode) {
      if (raw.endsWith('\r\n.\r\n')) {
        inDataMode = false;
        socket.pushServerLine('250 2.0.0 OK queued');
      }
      return;
    }

    const line = raw.trim();
    commands.push(line);

    if (line.startsWith('EHLO')) {
      socket.pushServerLine('250-smtp.example.com');
      if (!upgraded) {
        socket.pushServerLine('250-STARTTLS');
      }
      socket.pushServerLine('250 OK');
    } else if (line === 'STARTTLS') {
      socket.pushServerLine('220 Ready to start TLS');
    } else if (line === 'AUTH LOGIN') {
      socket.pushServerLine('334 VXNlcm5hbWU6');
    } else if (line === Buffer.from('user@example.com').toString('base64')) {
      socket.pushServerLine('334 UGFzc3dvcmQ6');
    } else if (line === Buffer.from('app-password').toString('base64')) {
      socket.pushServerLine('235 Authentication successful');
    } else if (line.startsWith('MAIL FROM:') || line.startsWith('RCPT TO:')) {
      socket.pushServerLine('250 OK');
    } else if (line === 'DATA') {
      inDataMode = true;
      socket.pushServerLine('354 End data with <CR><LF>.<CR><LF>');
    } else if (line === 'QUIT') {
      socket.pushServerLine('221 Bye');
    }
  };

  let initialSocket: FakeSmtpSocket | null = null;
  let upgradedSocket: FakeSmtpSocket | null = null;

  const client = new SmtpEmailClient(
    {
      host: 'smtp.example.com',
      port: 587,
      secure: false,
      user: 'user@example.com',
      pass: 'app-password',
      from: 'JOBBOARD <user@example.com>'
    },
    async () => {
      const socket = new FakeSmtpSocket(handleCommand);
      initialSocket = socket;
      socket.pushServerLine('220 smtp.example.com ESMTP');
      return socket;
    },
    async () => {
      upgraded = true;
      const socket = new FakeSmtpSocket(handleCommand);
      upgradedSocket = socket;
      return socket;
    }
  );

  await client.sendEmail({
    to: 'vyshnavpcnaravoor@gmail.com',
    subject: 'Hacker News (22 Dec 2026) — 1 story',
    text: 'Plain body',
    html: '<p>HTML body</p>'
  });

  assert.equal(upgraded, true);
  assert.equal((initialSocket as FakeSmtpSocket | null)?.resumeCount, 1);
  assert.equal((initialSocket as FakeSmtpSocket | null)?.timeoutValues.includes(0), true);
  assert.equal((upgradedSocket as FakeSmtpSocket | null)?.resumeCount, 1);
  assert.equal(commands.includes('STARTTLS'), true);
  assert.equal(commands.includes('AUTH LOGIN'), true);
  assert.equal(commands.includes('MAIL FROM:<user@example.com>'), true);
  assert.equal(commands.includes('RCPT TO:<vyshnavpcnaravoor@gmail.com>'), true);
  assert.equal(commands.includes('QUIT'), true);

  const mime = buildMimeMessage('JOBBOARD <user@example.com>', {
    to: 'vyshnavpcnaravoor@gmail.com',
    subject: 'HN Digest — Test\r\nBcc: evil@example.com',
    text: '.leading dot line',
    html: '<p>ok</p>'
  });
  assert.equal(mime.includes('\r\nBcc:'), false);
  assert.equal(mime.includes('=?UTF-8?B?'), true);
});

test('Hacker News HTTP endpoints enforce auth and support feed, sync, preview, and digest send', async () => {
  const secret = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
  const cipher = new AesGcmCipher(secret);
  const signer = new CookieSigner(secret);
  const userId = '11111111-1111-4111-8111-111111111111';
  const sessionId = '22222222-2222-4222-8222-222222222222';
  const user: User = {
    id: userId,
    email: 'vyshnavpcnaravoor@gmail.com',
    fullName: 'Vyshnav',
    avatarUrl: null,
    driveFolderId: null,
    createdAt: new Date(),
    updatedAt: new Date()
  };
  const session: AuthSession = {
    id: sessionId,
    userId,
    encryptedAccessToken: cipher.encrypt('token'),
    encryptedRefreshToken: null,
    accessTokenExpiresAt: new Date(Date.now() + 3600_000),
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + 3600_000)
  };
  const usersRepo: UserRepository = {
    findById: async (id) => (id === userId ? user : null),
    findByEmail: async () => user,
    upsertByEmail: async () => user,
    updateDriveFolderId: async () => undefined
  };
  const sessionsRepo: AuthSessionRepository = {
    create: async () => session,
    findActiveById: async (id) => (id === sessionId ? session : null),
    updateAccessToken: async () => undefined,
    deleteById: async () => undefined
  };
  const sentEmails: EmailMessage[] = [];
  const hnRepo = createInMemoryHackerNewsRepo();
  const feed: HackerNewsFeedPort = {
    fetchFrontPage: async () => [
      {
        hnId: '999',
        rank: 1,
        title: 'HTTP Test Story',
        url: 'https://news.ycombinator.com/item?id=999',
        domain: null,
        points: 100,
        author: 'tester',
        postedAt: new Date('2026-12-22T01:00:00.000Z'),
        ageText: '1 hour ago',
        commentsCount: 4
      }
    ],
    fetchNewestPage: async () => ({
      stories: [
        {
          hnId: '999',
          rank: 1,
          title: 'HTTP Test Story',
          url: 'https://news.ycombinator.com/item?id=999',
          domain: null,
          points: 100,
          author: 'tester',
          postedAt: new Date('2026-12-22T01:00:00.000Z'),
          ageText: '1 hour ago',
          commentsCount: 4
        }
      ],
      nextPageUrl: null
    })
  };
  const emailSender: EmailSenderPort = {
    isConfigured: () => true,
    sendEmail: async (message) => {
      sentEmails.push(message);
    }
  };
  const env: AppEnv = {
    port: 0,
    nodeEnv: 'test',
    appOrigin: 'http://127.0.0.1',
    databaseUrl: '',
    allowedGoogleEmail: 'vyshnavpcnaravoor@gmail.com',
    googleClientId: '',
    googleClientSecret: '',
    googleRedirectUri: 'http://127.0.0.1/api/auth/google/callback',
    googleDriveFolderId: '',
    sessionSecret: secret,
    hnDigestEnabled: true,
    hnDigestToEmail: 'vyshnavpcnaravoor@gmail.com',
    hnDigestHour: 7,
    hnDigestMinute: 0,
    hnDigestTimezone: 'Asia/Kolkata'
  };

  const server = createAppServer({
    env,
    pool: null,
    users: usersRepo,
    authSessions: sessionsRepo,
    hackerNews: hnRepo,
    hackerNewsFeed: feed,
    emailSender,
    enableScheduler: false,
    staticDir: null
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  const cookieHeader = `jobboard_sid=${encodeURIComponent(signer.sign(sessionId))}`;

  try {
    const unauthRes = await fetch(`${baseUrl}/api/hacker-news`);
    assert.equal(unauthRes.status, 401);

    const syncRes = await fetch(`${baseUrl}/api/hacker-news/sync`, {
      method: 'POST',
      headers: { Cookie: cookieHeader }
    });
    assert.equal(syncRes.status, 200);
    const syncBody = (await syncRes.json()) as HackerNewsSyncResultDto;
    assert.equal(syncBody.fetchedCount, 1);
    assert.equal(syncBody.newCount, 1);

    const feedRes = await fetch(`${baseUrl}/api/hacker-news`, {
      headers: { Cookie: cookieHeader }
    });
    assert.equal(feedRes.status, 200);
    const feedBody = (await feedRes.json()) as HackerNewsFeedResponseDto;
    assert.equal(feedBody.stories[0]?.title, 'HTTP Test Story');
    assert.equal(feedBody.stories[0]?.isNew, true);
    assert.equal(feedBody.stories[0]?.isRead, false);
    assert.equal(feedBody.status.unreadCount, 1);
    assert.equal(feedBody.status.syncIntervalMinutes, 30);
    assert.equal(feedBody.status.emailLimit, 30);
    assert.equal(feedBody.status.scheduleTime, '07:00');
    assert.equal(feedBody.status.scheduleTimezone, 'Asia/Kolkata');

    const readRes = await fetch(`${baseUrl}/api/hacker-news/read`, {
      method: 'POST',
      headers: { Cookie: cookieHeader, 'Content-Type': 'application/json' },
      body: JSON.stringify({ hnIds: ['999'] })
    });
    assert.equal(readRes.status, 200);
    const readBody = (await readRes.json()) as HackerNewsReadUpdateResultDto;
    assert.equal(readBody.updatedCount, 1);
    assert.equal(readBody.status.unreadCount, 0);

    const unreadRes = await fetch(`${baseUrl}/api/hacker-news/999/unread`, {
      method: 'POST',
      headers: { Cookie: cookieHeader }
    });
    assert.equal(unreadRes.status, 200);
    const unreadBody = (await unreadRes.json()) as HackerNewsReadUpdateResultDto;
    assert.equal(unreadBody.updatedCount, 1);
    assert.equal(unreadBody.status.unreadCount, 1);

    const markAllRes = await fetch(`${baseUrl}/api/hacker-news/read`, {
      method: 'POST',
      headers: { Cookie: cookieHeader, 'Content-Type': 'application/json' },
      body: JSON.stringify({ markAll: true })
    });
    assert.equal(markAllRes.status, 200);
    const markAllBody = (await markAllRes.json()) as HackerNewsReadUpdateResultDto;
    assert.equal(markAllBody.updatedCount, 1);
    assert.equal(markAllBody.status.unreadCount, 0);

    const previewRes = await fetch(`${baseUrl}/api/hacker-news/email-preview?scope=new`, {
      headers: { Cookie: cookieHeader }
    });
    assert.equal(previewRes.status, 200);
    const previewBody = (await previewRes.json()) as HackerNewsEmailPreviewDto;
    assert.equal(previewBody.storyCount, 1);
    assert.match(previewBody.html, /#f6f6ef/);

    const sendRes = await fetch(`${baseUrl}/api/hacker-news/send-digest`, {
      method: 'POST',
      headers: { Cookie: cookieHeader, 'Content-Type': 'application/json' },
      body: JSON.stringify({ force: false })
    });
    assert.equal(sendRes.status, 200);
    const sendBody = (await sendRes.json()) as HackerNewsSendDigestResultDto;
    assert.equal(sendBody.sent, true);
    assert.equal(sendBody.sentCount, 1);
    assert.equal(sentEmails.length, 1);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
});
