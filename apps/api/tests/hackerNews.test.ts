import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import type {
  HackerNewsEmailPreviewDto,
  HackerNewsFeedResponseDto,
  HackerNewsSendDigestResultDto,
  HackerNewsSyncResultDto
} from '@jobboard/shared';
import {
  getLocalDateTimeParts,
  RunScheduledHackerNewsDigestUseCase,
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
  parseHackerNewsFrontPageHtml
} from '../src/infrastructure/hackerNews/HackerNewsHtmlClient.js';
import { AesGcmCipher } from '../src/infrastructure/security/AesGcmCipher.js';
import { CookieSigner } from '../src/infrastructure/security/CookieSigner.js';
import { createAppServer } from '../src/interfaces/http/server.js';

function createInMemoryHackerNewsRepo(): HackerNewsRepository {
  const stories = new Map<string, HackerNewsStory>();
  let lastSyncedAt: Date | null = null;
  let lastEmailedAt: Date | null = null;
  let lastDigestDate: string | null = null;
  let lastRunError: string | null = null;

  return {
    async getFrontPage() {
      return Array.from(stories.values())
        .filter((story) => story.onFrontPage)
        .sort((a, b) => a.rank - b.rank);
    },
    async getPendingDigestStories() {
      return Array.from(stories.values())
        .filter((story) => story.onFrontPage && story.emailedAt === null)
        .sort((a, b) => a.rank - b.rank);
    },
    async replaceFrontPage(incoming: ParsedHackerNewsStory[], syncedAt: Date) {
      for (const story of stories.values()) {
        story.onFrontPage = false;
      }
      for (const item of incoming) {
        const existing = stories.get(item.hnId);
        if (existing) {
          existing.rank = item.rank;
          existing.title = item.title;
          existing.url = item.url;
          existing.domain = item.domain;
          existing.points = item.points;
          existing.author = item.author;
          existing.postedAt = item.postedAt ?? existing.postedAt;
          existing.ageText = item.ageText;
          existing.commentsCount = item.commentsCount;
          existing.onFrontPage = true;
          existing.lastSeenAt = syncedAt;
        } else {
          stories.set(item.hnId, {
            ...item,
            onFrontPage: true,
            firstSeenAt: syncedAt,
            lastSeenAt: syncedAt,
            emailedAt: null
          });
        }
      }
      lastSyncedAt = syncedAt;
    },
    async markStoriesEmailed(hnIds: string[], emailedAt: Date) {
      for (const hnId of hnIds) {
        const story = stories.get(hnId);
        if (story && story.emailedAt === null) {
          story.emailedAt = emailedAt;
        }
      }
    },
    async getDigestState(): Promise<HackerNewsDigestState> {
      const all = Array.from(stories.values());
      return {
        lastSyncedAt,
        lastEmailedAt,
        lastDigestDate,
        lastRunError,
        newCount: all.filter((story) => story.onFrontPage && story.emailedAt === null).length,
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
});

test('renderHackerNewsEmail keeps classic HN styling and escapes untrusted HTML', () => {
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
        emailedAt: null
      }
    ],
    '22 Dec 2026',
    'new'
  );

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
    fetchFrontPage: async () => currentStories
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
    ]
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
    assert.equal(feedBody.status.scheduleTime, '07:00');
    assert.equal(feedBody.status.scheduleTimezone, 'Asia/Kolkata');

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
