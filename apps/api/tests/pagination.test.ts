import assert from 'node:assert/strict';
import test from 'node:test';
import type {
  CompanyDto,
  HackerNewsFeedResponseDto,
  HrContactDto,
  JobApplicationListItemDto,
  LeetCodeQuestionDto,
  PaginatedResponseDto,
  PaginationParams,
  ResumeDto
} from '@jobboard/shared';
import { parseOptionalPagination } from '../src/application/validation/inputValidators.js';
import type { AuthSession } from '../src/domain/entities/AuthSession.js';
import type { HackerNewsStory } from '../src/domain/entities/HackerNews.js';
import type { User } from '../src/domain/entities/User.js';
import { DomainError } from '../src/domain/errors/DomainError.js';
import type { AuthSessionRepository } from '../src/domain/repositories/AuthSessionRepository.js';
import type { CompanyRepository } from '../src/domain/repositories/CompanyRepository.js';
import type { HackerNewsRepository } from '../src/domain/repositories/HackerNewsRepository.js';
import type { HrRepository } from '../src/domain/repositories/HrRepository.js';
import type { JobApplicationRepository } from '../src/domain/repositories/JobApplicationRepository.js';
import type { LeetCodeRepository } from '../src/domain/repositories/LeetCodeRepository.js';
import type { ResumeRepository } from '../src/domain/repositories/ResumeRepository.js';
import type { UserRepository } from '../src/domain/repositories/UserRepository.js';
import type { AppEnv } from '../src/infrastructure/config/env.js';
import { computePagination } from '../src/infrastructure/db/repositories/pgRowMappers.js';
import { AesGcmCipher } from '../src/infrastructure/security/AesGcmCipher.js';
import { CookieSigner } from '../src/infrastructure/security/CookieSigner.js';
import { createAppServer } from '../src/interfaces/http/server.js';

function slicePage<T>(items: T[], pagination: PaginationParams): PaginatedResponseDto<T> {
  const meta = computePagination(items.length, pagination.page, pagination.limit);
  return {
    items: items.slice(meta.offset, meta.offset + meta.limit),
    total: meta.total,
    page: meta.page,
    limit: meta.limit,
    totalPages: meta.totalPages
  };
}

test('parseOptionalPagination and computePagination validate bounds and clamp pages', () => {
  assert.equal(parseOptionalPagination(undefined, undefined), undefined);
  assert.equal(parseOptionalPagination('', '   '), undefined);
  assert.deepEqual(parseOptionalPagination('2', undefined), { page: 2, limit: 10 });
  assert.deepEqual(parseOptionalPagination(undefined, '20'), { page: 1, limit: 20 });
  assert.deepEqual(parseOptionalPagination('3', '50'), { page: 3, limit: 50 });

  for (const [rawPage, rawLimit] of [
    ['0', '10'],
    ['-1', '10'],
    ['abc', '10'],
    ['1.5', '10'],
    ['1', '0'],
    ['1', '101'],
    ['1', 'notanumber']
  ]) {
    assert.throws(
      () => parseOptionalPagination(rawPage, rawLimit),
      (error: unknown) => error instanceof DomainError && error.code === 'VALIDATION'
    );
  }

  assert.deepEqual(computePagination(0, 4, 10), {
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
    offset: 0
  });
  assert.deepEqual(computePagination(25, 9, 10), {
    total: 25,
    page: 3,
    limit: 10,
    totalPages: 3,
    offset: 20
  });
});

test('All list HTTP endpoints support DB-level pagination while keeping array compatibility', async () => {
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
    sessionSecret: 'pagination-test-session-secret-0123456789'
  };
  const cipher = new AesGcmCipher(env.sessionSecret);
  const signer = new CookieSigner(env.sessionSecret);
  const user: User = {
    id: '11111111-1111-4111-8111-111111111111',
    email: env.allowedGoogleEmail,
    fullName: 'Vyshnav',
    avatarUrl: null,
    driveFolderId: null,
    createdAt: new Date(),
    updatedAt: new Date()
  };
  const session: AuthSession = {
    id: '22222222-2222-4222-8222-222222222222',
    userId: user.id,
    encryptedAccessToken: cipher.encrypt('token'),
    encryptedRefreshToken: null,
    accessTokenExpiresAt: new Date(Date.now() + 3600_000),
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + 3600_000)
  };
  const nowIso = '2026-12-25T00:00:00.000Z';

  const jobItems: JobApplicationListItemDto[] = Array.from({ length: 5 }, (_, idx) => ({
    id: `job-${idx + 1}`,
    jobTitle: `Engineer ${idx + 1}`,
    jobUrl: null,
    status: 'APPLIED',
    appliedAt: '2026-12-20',
    workMode: 'Remote',
    salaryRange: null,
    location: null,
    companyId: 'comp-1',
    companyName: 'Acme',
    websiteId: null,
    websiteUrl: null,
    hrContacts: [],
    resumeId: null,
    resumeTitle: null,
    resumeDriveUrl: null,
    cautionedAt: null,
    cautionReason: null,
    archivedAt: null,
    createdAt: nowIso,
    updatedAt: nowIso
  }));
  const companyItems: CompanyDto[] = Array.from({ length: 5 }, (_, idx) => ({
    id: `comp-${idx + 1}`,
    name: `Company ${idx + 1}`,
    industry: null,
    location: null,
    notes: null,
    websites: [],
    hrCount: 0,
    applicationCount: idx,
    cautiousApplicationCount: 0,
    archivedAt: null,
    createdAt: nowIso,
    updatedAt: nowIso
  }));
  const hrItems: HrContactDto[] = Array.from({ length: 5 }, (_, idx) => ({
    id: `hr-${idx + 1}`,
    companyId: null,
    companyName: null,
    fullName: `Recruiter ${idx + 1}`,
    email: null,
    phone: null,
    linkedinUrl: null,
    roleTitle: null,
    notes: null,
    applicationCount: 0,
    cautiousApplicationCount: 0,
    archivedAt: null,
    createdAt: nowIso,
    updatedAt: nowIso
  }));
  const resumeItems: ResumeDto[] = Array.from({ length: 5 }, (_, idx) => ({
    id: `res-${idx + 1}`,
    title: `Resume ${idx + 1}`,
    version: idx + 1,
    fileName: `cv_v${idx + 1}.pdf`,
    mimeType: 'application/pdf',
    fileSizeBytes: 1024,
    driveFileId: null,
    driveUrl: `https://drive.google.com/file/d/${idx + 1}/view`,
    applicationCount: 5 - idx,
    archivedAt: null,
    createdAt: nowIso
  }));
  const boardItems: LeetCodeQuestionDto[] = Array.from({ length: 5 }, (_, idx) => ({
    id: `lc-${idx + 1}`,
    frontendQuestionId: String(idx + 1),
    title: `Problem ${idx + 1}`,
    titleSlug: `problem-${idx + 1}`,
    difficulty: 'EASY',
    track: 'JS',
    topicTags: [],
    acRate: 50,
    isPaidOnly: false,
    status: 'SOLVED',
    dailyTaskDate: null,
    isDailyTaskToday: false,
    assignedDate: '2026-12-20',
    delayDays: 0,
    urgency: 'SOLVED',
    solvedAt: nowIso,
    notes: null,
    createdAt: nowIso,
    updatedAt: nowIso
  }));
  const hnStories: HackerNewsStory[] = Array.from({ length: 5 }, (_, idx) => ({
    hnId: String(100 + idx),
    rank: idx + 1,
    title: `HN Story ${idx + 1}`,
    url: `https://example.com/${idx + 1}`,
    domain: 'example.com',
    points: (idx + 1) * 10,
    author: 'alice',
    postedAt: new Date(Date.UTC(2026, 11, 25, 0, 5 - idx)),
    ageText: `${idx + 1}m ago`,
    commentsCount: idx,
    onFrontPage: true,
    firstSeenAt: new Date(nowIso),
    lastSeenAt: new Date(nowIso),
    emailedAt: idx % 2 === 0 ? null : new Date(nowIso),
    readAt: idx === 0 ? new Date(nowIso) : null
  }));

  const users: UserRepository = {
    findById: async (id) => (id === user.id ? user : null),
    findByEmail: async () => user,
    upsertByEmail: async () => user,
    updateDriveFolderId: async () => undefined
  };
  const authSessions: AuthSessionRepository = {
    create: async () => session,
    findActiveById: async (id) => (id === session.id ? session : null),
    updateAccessToken: async () => undefined,
    deleteById: async () => undefined
  };
  const jobs: JobApplicationRepository = {
    listByUser: async () => jobItems,
    listPageByUser: async (_uid, _filters, pagination) => slicePage(jobItems, pagination),
    findDetailById: async () => null,
    findCautiousMatches: async () => [],
    createAtomic: async () => {
      throw new Error('unused');
    },
    updateStatus: async () => null,
    addNote: async () => null,
    update: async () => null,
    updateDraft: async () => null,
    promoteDraft: async () => null,
    setCaution: async () => null,
    setArchived: async () => null,
    deleteDraftById: async () => false,
    autoRejectStale: async () => ({ updatedCount: 0, affectedUserIds: [] })
  };
  const companies: CompanyRepository = {
    listByUser: async () => companyItems,
    listPageByUser: async (_uid, _filters, pagination) => slicePage(companyItems, pagination),
    findById: async () => null,
    create: async () => {
      throw new Error('unused');
    },
    update: async () => null,
    setArchived: async () => null
  };
  const hrs: HrRepository = {
    listByUser: async () => hrItems,
    listPageByUser: async (_uid, _filters, pagination) => slicePage(hrItems, pagination),
    findById: async () => null,
    create: async () => {
      throw new Error('unused');
    },
    update: async () => null,
    setArchived: async () => null
  };
  let capturedResumeSort: string | undefined;
  const resumes: ResumeRepository = {
    listByUser: async () => resumeItems,
    listPageByUser: async (_uid, filters, pagination) => {
      capturedResumeSort = filters.sort;
      const sorted = [...resumeItems];
      if (filters.sort === 'version') {
        sorted.sort((a, b) => b.version - a.version);
      } else if (filters.sort === 'apps') {
        sorted.sort((a, b) => b.applicationCount - a.applicationCount);
      }
      return slicePage(sorted, pagination);
    },
    findById: async () => null,
    getMaxVersionByBaseFileName: async () => 0,
    create: async () => {
      throw new Error('unused');
    },
    setArchived: async () => null
  };
  const leetcode: LeetCodeRepository = {
    getCatalogSyncStatus: async () => {
      throw new Error('unused');
    },
    touchCatalogChecked: async () => undefined,
    upsertCatalogBatch: async () => 0,
    finalizeCatalogSync: async () => undefined,
    listCatalogTags: async () => [],
    searchCatalog: async () => {
      throw new Error('unused');
    },
    findCatalogBySlug: async () => null,
    findActiveUnsolvedQuestion: async () => null,
    getDashboard: async () => {
      throw new Error('unused');
    },
    listBoard: async () => boardItems,
    listBoardPage: async (_uid, _filters, pagination) => slicePage(boardItems, pagination),
    upsertBoardQuestion: async () => {
      throw new Error('unused');
    },
    importSolvedQuestions: async () => ({ importedCount: 0, unmatchedItems: [] }),
    updateBoardQuestion: async () => null,
    deleteBoardQuestion: async () => false
  };
  const hackerNews: HackerNewsRepository = {
    getFrontPage: async () => hnStories,
    listStoriesPage: async (filters, pagination) => {
      const filtered = hnStories.filter((story) => {
        if (filters.digest === 'UNREAD' && story.readAt !== null) {
          return false;
        }
        return true;
      });
      if (filters.sort === 'points') {
        filtered.sort((a, b) => (b.points ?? -1) - (a.points ?? -1));
      }
      return slicePage(filtered, pagination);
    },
    getPendingDigestStories: async () => [],
    findExistingIds: async () => new Set(),
    upsertStories: async () => undefined,
    markStoriesEmailed: async () => undefined,
    markStoriesRead: async () => 0,
    markStoryUnread: async () => 0,
    markAllRead: async () => 0,
    getDigestState: async () => ({
      lastSyncedAt: null,
      lastEmailedAt: null,
      lastDigestDate: null,
      lastRunError: null,
      lastSyncError: null,
      newCount: 3,
      unreadCount: 4,
      totalTracked: 5
    }),
    updateDigestState: async () => undefined
  };

  const server = createAppServer({
    env,
    pool: null,
    users,
    authSessions,
    jobs,
    companies,
    hrs,
    resumes,
    leetcode,
    hackerNews,
    enableScheduler: false,
    staticDir: null
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const headers = { Cookie: `jobboard_sid=${encodeURIComponent(signer.sign(session.id))}` };

  try {
    for (const [endpoint, expectedFirstId] of [
      ['/api/jobs', 'job-3'],
      ['/api/companies', 'comp-3'],
      ['/api/hrs', 'hr-3'],
      ['/api/leetcode/questions', 'lc-3']
    ] as const) {
      const unpaginated = (await (await fetch(`${baseUrl}${endpoint}`, { headers })).json()) as Array<{
        id: string;
      }>;
      assert.equal(Array.isArray(unpaginated), true);
      assert.equal(unpaginated.length, 5);

      const page2Res = await fetch(`${baseUrl}${endpoint}?page=2&limit=2`, { headers });
      assert.equal(page2Res.status, 200);
      const page2 = (await page2Res.json()) as PaginatedResponseDto<{ id: string }>;
      assert.equal(page2.total, 5);
      assert.equal(page2.page, 2);
      assert.equal(page2.limit, 2);
      assert.equal(page2.totalPages, 3);
      assert.equal(page2.items.length, 2);
      assert.equal(page2.items[0]?.id, expectedFirstId);

      const clampedRes = await fetch(`${baseUrl}${endpoint}?page=99&limit=2`, { headers });
      const clamped = (await clampedRes.json()) as PaginatedResponseDto<{ id: string }>;
      assert.equal(clamped.page, 3);
      assert.equal(clamped.items.length, 1);

      const badLimitRes = await fetch(`${baseUrl}${endpoint}?limit=500`, { headers });
      assert.equal(badLimitRes.status, 400);
    }

    const resumesUnpaginated = (await (
      await fetch(`${baseUrl}/api/resumes`, { headers })
    ).json()) as ResumeDto[];
    assert.equal(resumesUnpaginated.length, 5);

    const resumesPage = (await (
      await fetch(`${baseUrl}/api/resumes?page=1&limit=2&sort=version`, { headers })
    ).json()) as PaginatedResponseDto<ResumeDto>;
    assert.equal(capturedResumeSort, 'version');
    assert.equal(resumesPage.total, 5);
    assert.equal(resumesPage.items[0]?.version, 5);

    const badResumeSort = await fetch(`${baseUrl}/api/resumes?sort=bogus&page=1&limit=2`, {
      headers
    });
    assert.equal(badResumeSort.status, 400);

    const hnRes = await fetch(`${baseUrl}/api/hacker-news?digest=UNREAD&sort=points&page=2&limit=2`, {
      headers
    });
    assert.equal(hnRes.status, 200);
    const hnBody = (await hnRes.json()) as HackerNewsFeedResponseDto;
    assert.equal(hnBody.total, 4);
    assert.equal(hnBody.page, 2);
    assert.equal(hnBody.limit, 2);
    assert.equal(hnBody.totalPages, 2);
    assert.equal(hnBody.stories.length, 2);
    assert.equal(hnBody.stories[0]?.points, 30);

    const badHnDigest = await fetch(`${baseUrl}/api/hacker-news?digest=INVALID`, { headers });
    assert.equal(badHnDigest.status, 400);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
});
