import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifyLeetCodeUrgency,
  parseSolvedLeetCodeJson,
  type ImportSolvedLeetCodeQuestionsResultDto,
  type LeetCodeCatalogSyncStatusDto,
  type LeetCodeDashboardDto,
  type LeetCodeQuestionDto,
  type LeetCodeSearchResponseDto,
  type UpdateLeetCodeQuestionInput
} from '@jobboard/shared';
import {
  ImportSolvedLeetCodeQuestionsUseCase,
  SyncLeetCodeCatalogUseCase
} from '../src/application/useCases/leetcode/LeetCodeUseCases.js';
import type { AuthSession } from '../src/domain/entities/AuthSession.js';
import type { LeetCodeCatalogEntry } from '../src/domain/entities/LeetCodeQuestion.js';
import type { User } from '../src/domain/entities/User.js';
import { DomainError } from '../src/domain/errors/DomainError.js';
import type { AuthSessionRepository } from '../src/domain/repositories/AuthSessionRepository.js';
import type {
  LeetCodeBoardFilters,
  LeetCodeCatalogSearchFilters,
  LeetCodeRepository,
  UpsertBoardQuestionParams
} from '../src/domain/repositories/LeetCodeRepository.js';
import type { UserRepository } from '../src/domain/repositories/UserRepository.js';
import type { LeetCodeCatalogPort } from '../src/domain/services/LeetCodeCatalogPort.js';
import type { AppEnv } from '../src/infrastructure/config/env.js';
import { LeetCodeGraphqlClient } from '../src/infrastructure/leetcode/LeetCodeGraphqlClient.js';
import { AesGcmCipher } from '../src/infrastructure/security/AesGcmCipher.js';
import { CookieSigner } from '../src/infrastructure/security/CookieSigner.js';
import { createAppServer } from '../src/interfaces/http/server.js';

function createInMemoryLeetCodeRepo() {
  const catalog = new Map<string, LeetCodeCatalogEntry>();
  const board = new Map<string, LeetCodeQuestionDto>();
  let remoteTotal = 0;
  let latestFrontendId: string | null = null;
  let lastCheckedAt: Date | null = null;
  let lastSyncedAt: Date | null = null;

  const syncStatus = (staleMs: number): LeetCodeCatalogSyncStatusDto => ({
    catalogCount: catalog.size,
    remoteTotal,
    latestFrontendId,
    lastCheckedAt: lastCheckedAt ? lastCheckedAt.toISOString() : null,
    lastSyncedAt: lastSyncedAt ? lastSyncedAt.toISOString() : null,
    isStale:
      catalog.size === 0 ||
      lastCheckedAt === null ||
      Date.now() - lastCheckedAt.getTime() >= staleMs
  });

  const repo: LeetCodeRepository = {
    getCatalogSyncStatus: async (staleMs) => syncStatus(staleMs),
    touchCatalogChecked: async (nextTotal, nextLatest) => {
      remoteTotal = nextTotal;
      latestFrontendId = nextLatest ?? latestFrontendId;
      lastCheckedAt = new Date();
    },
    upsertCatalogBatch: async (items) => {
      for (const item of items) {
        catalog.set(item.titleSlug, item);
      }
      return items.length;
    },
    finalizeCatalogSync: async (nextTotal, nextLatest) => {
      remoteTotal = nextTotal;
      latestFrontendId = nextLatest ?? latestFrontendId;
      const now = new Date();
      lastCheckedAt = now;
      lastSyncedAt = now;
    },
    searchCatalog: async (_userId, filters: LeetCodeCatalogSearchFilters): Promise<LeetCodeSearchResponseDto> => {
      const all = Array.from(catalog.values()).filter((entry) => {
        if (filters.difficulty && entry.difficulty !== filters.difficulty) {
          return false;
        }
        if (filters.track && entry.track !== filters.track) {
          return false;
        }
        if (filters.tag && !entry.topicTags.some((t) => t.slug === filters.tag)) {
          return false;
        }
        if (filters.query) {
          const q = filters.query.toLowerCase();
          return (
            entry.title.toLowerCase().includes(q) ||
            entry.titleSlug.toLowerCase().includes(q) ||
            entry.frontendQuestionId === filters.query.trim()
          );
        }
        return true;
      });
      const offset = (filters.page - 1) * filters.limit;
      const pageItems = all.slice(offset, offset + filters.limit).map((entry) => {
        const boardMatch = Array.from(board.values()).find((q) => q.titleSlug === entry.titleSlug);
        return {
          ...entry,
          inLeetBoard: Boolean(boardMatch),
          boardQuestionId: boardMatch?.id ?? null,
          boardStatus: boardMatch?.status ?? null,
          isDailyTask: boardMatch?.isDailyTaskToday ?? false
        };
      });
      const active = Array.from(board.values()).find((q) => q.status !== 'SOLVED');
      return {
        items: pageItems,
        total: all.length,
        page: filters.page,
        limit: filters.limit,
        syncStatus: syncStatus(filters.staleThresholdMs),
        activeUnsolvedQuestion: active
          ? {
              id: active.id,
              frontendQuestionId: active.frontendQuestionId,
              title: active.title,
              titleSlug: active.titleSlug,
              status: active.status,
              assignedDate: active.assignedDate,
              delayDays: active.delayDays,
              urgency: active.urgency
            }
          : null
      };
    },
    findCatalogBySlug: async (slug) => catalog.get(slug.toLowerCase()) ?? null,
    findActiveUnsolvedQuestion: async () => {
      const active = Array.from(board.values()).find((q) => q.status !== 'SOLVED');
      return active
        ? {
            id: active.id,
            frontendQuestionId: active.frontendQuestionId,
            title: active.title,
            titleSlug: active.titleSlug,
            status: active.status,
            assignedDate: active.assignedDate,
            delayDays: active.delayDays,
            urgency: active.urgency
          }
        : null;
    },
    getDashboard: async (_userId, staleMs): Promise<LeetCodeDashboardDto> => {
      const items = Array.from(board.values());
      const countBy = (track: 'JS' | 'SQL', diff: 'EASY' | 'MEDIUM' | 'HARD') =>
        items.filter((i) => i.track === track && i.status === 'SOLVED' && i.difficulty === diff)
          .length;
      const jsLow = countBy('JS', 'EASY');
      const jsMed = countBy('JS', 'MEDIUM');
      const jsHigh = countBy('JS', 'HARD');
      const sqlLow = countBy('SQL', 'EASY');
      const sqlMed = countBy('SQL', 'MEDIUM');
      const sqlHigh = countBy('SQL', 'HARD');

      return {
        jsSolved: { low: jsLow, medium: jsMed, high: jsHigh, total: jsLow + jsMed + jsHigh },
        sqlSolved: { low: sqlLow, medium: sqlMed, high: sqlHigh, total: sqlLow + sqlMed + sqlHigh },
        totalInBoard: items.length,
        dailyTasks: items.filter((i) => i.isDailyTaskToday),
        syncStatus: syncStatus(staleMs)
      };
    },
    listBoard: async (_userId, filters: LeetCodeBoardFilters) =>
      Array.from(board.values()).filter((item) => {
        if (filters.difficulty && item.difficulty !== filters.difficulty) return false;
        if (filters.track && item.track !== filters.track) return false;
        if (filters.status && item.status !== filters.status) return false;
        if (filters.query) {
          const q = filters.query.toLowerCase();
          return item.title.toLowerCase().includes(q) || item.titleSlug.toLowerCase().includes(q);
        }
        return true;
      }),
    upsertBoardQuestion: async (_userId, params: UpsertBoardQuestionParams) => {
      const existing = Array.from(board.values()).find((q) => q.titleSlug === params.titleSlug);
      const today = new Date().toISOString().slice(0, 10);
      const nextStatus = params.status ?? existing?.status ?? 'TODO';
      const nextDaily =
        params.setForToday === undefined
          ? existing?.dailyTaskDate ?? null
          : params.setForToday
            ? today
            : null;
      const createdAt = existing?.createdAt ?? new Date().toISOString();
      const assignedDate = nextDaily ?? createdAt.slice(0, 10);
      const { delayDays, urgency } = classifyLeetCodeUrgency(nextStatus, assignedDate, today);
      const dto: LeetCodeQuestionDto = {
        id: existing?.id ?? `lc-${board.size + 1}`,
        frontendQuestionId: params.frontendQuestionId,
        title: params.title,
        titleSlug: params.titleSlug,
        difficulty: params.difficulty,
        track: params.track,
        topicTags: params.topicTags,
        acRate: params.acRate,
        isPaidOnly: params.isPaidOnly,
        status: nextStatus,
        dailyTaskDate: nextDaily,
        isDailyTaskToday: nextDaily === today,
        assignedDate,
        delayDays,
        urgency,
        solvedAt: nextStatus === 'SOLVED' ? (existing?.solvedAt ?? new Date().toISOString()) : null,
        notes: params.notes !== undefined ? params.notes : (existing?.notes ?? null),
        createdAt,
        updatedAt: new Date().toISOString()
      };
      board.set(dto.id, dto);
      return dto;
    },
    updateBoardQuestion: async (_userId, id, input: UpdateLeetCodeQuestionInput) => {
      const existing = board.get(id);
      if (!existing) return null;
      const today = new Date().toISOString().slice(0, 10);
      const nextStatus = input.status ?? existing.status;
      const nextDaily =
        input.setForToday === undefined
          ? existing.dailyTaskDate
          : input.setForToday
            ? today
            : null;
      const assignedDate = nextDaily ?? existing.createdAt.slice(0, 10);
      const { delayDays, urgency } = classifyLeetCodeUrgency(nextStatus, assignedDate, today);
      const updated: LeetCodeQuestionDto = {
        ...existing,
        status: nextStatus,
        track: input.track ?? existing.track,
        dailyTaskDate: nextDaily,
        isDailyTaskToday: nextDaily === today,
        assignedDate,
        delayDays,
        urgency,
        solvedAt: nextStatus === 'SOLVED' ? (existing.solvedAt ?? new Date().toISOString()) : null,
        notes: input.notes !== undefined ? input.notes : existing.notes,
        updatedAt: new Date().toISOString()
      };
      board.set(id, updated);
      return updated;
    },
    deleteBoardQuestion: async (_userId, id) => board.delete(id),
    importSolvedQuestions: async (_userId, items) => {
      const unmatchedItems: string[] = [];
      let importedCount = 0;
      for (const item of items) {
        const catalogEntry =
          (item.titleSlug ? catalog.get(item.titleSlug.toLowerCase()) : undefined) ??
          (item.frontendQuestionId
            ? Array.from(catalog.values()).find(
                (entry) => entry.frontendQuestionId === item.frontendQuestionId
              )
            : undefined);
        const resolvedSlug = catalogEntry?.titleSlug ?? item.titleSlug;
        const resolvedTitle = catalogEntry?.title ?? item.title;
        if (!resolvedSlug || !resolvedTitle) {
          unmatchedItems.push(item.titleSlug ?? item.frontendQuestionId ?? 'unknown');
          continue;
        }
        const existing = Array.from(board.values()).find(
          (q) => q.titleSlug.toLowerCase() === resolvedSlug.toLowerCase()
        );
        const today = new Date().toISOString().slice(0, 10);
        const createdAt = existing?.createdAt ?? new Date().toISOString();
        const assignedDate = existing?.dailyTaskDate ?? createdAt.slice(0, 10);
        const dto: LeetCodeQuestionDto = {
          id: existing?.id ?? `lc-${board.size + 1}`,
          frontendQuestionId:
            catalogEntry?.frontendQuestionId ?? item.frontendQuestionId ?? existing?.frontendQuestionId ?? null,
          title: resolvedTitle,
          titleSlug: resolvedSlug,
          difficulty: catalogEntry?.difficulty ?? item.difficulty ?? 'MEDIUM',
          track: item.track ?? catalogEntry?.track ?? 'JS',
          topicTags: catalogEntry?.topicTags ?? [],
          acRate: catalogEntry?.acRate ?? null,
          isPaidOnly: catalogEntry?.isPaidOnly ?? false,
          status: 'SOLVED',
          dailyTaskDate: existing?.dailyTaskDate ?? null,
          isDailyTaskToday: existing?.dailyTaskDate === today,
          assignedDate,
          delayDays: 0,
          urgency: 'SOLVED',
          solvedAt: existing?.solvedAt ?? new Date().toISOString(),
          notes: existing?.notes ?? null,
          createdAt,
          updatedAt: new Date().toISOString()
        };
        board.set(dto.id, dto);
        importedCount += 1;
      }
      return { importedCount, unmatchedItems };
    }
  };

  return {
    repo,
    expireCheckTimestamp: () => {
      lastCheckedAt = new Date(Date.now() - 12 * 60 * 60 * 1000);
    }
  };
}

test('LeetCodeGraphqlClient parses problemsetQuestionList and classifies SQL vs JS tracks', async () => {
  const fakeFetch: typeof fetch = async () =>
    new Response(
      JSON.stringify({
        data: {
          problemsetQuestionList: {
            total: 2,
            questions: [
              {
                frontendQuestionId: '1',
                title: 'Two Sum',
                titleSlug: 'two-sum',
                difficulty: 'Easy',
                acRate: 53.456,
                paidOnly: false,
                topicTags: [{ name: 'Array', slug: 'array' }]
              },
              {
                frontendQuestionId: '175',
                title: 'Combine Two Tables',
                titleSlug: 'combine-two-tables',
                difficulty: 'Easy',
                acRate: 76.12,
                paidOnly: false,
                topicTags: [{ name: 'Database', slug: 'database' }]
              }
            ]
          }
        }
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );

  const client = new LeetCodeGraphqlClient(fakeFetch);
  const batch = await client.fetchCatalogBatch(0, 2);
  assert.equal(batch.totalNum, 2);
  assert.equal(batch.items[0]?.track, 'JS');
  assert.equal(batch.items[0]?.difficulty, 'EASY');
  assert.equal(batch.items[0]?.acRate, 53.46);
  assert.equal(batch.items[1]?.track, 'SQL');

  const blockedClient = new LeetCodeGraphqlClient(async () => new Response('blocked', { status: 403 }));
  await assert.rejects(
    () => blockedClient.probeCatalog(),
    (error: unknown) => error instanceof DomainError && error.code === 'EXTERNAL_SERVICE'
  );
});

test('SyncLeetCodeCatalogUseCase skips sync when up-to-date and syncs batches when LeetCode updates', async () => {
  const { repo, expireCheckTimestamp } = createInMemoryLeetCodeRepo();
  let remoteItems: LeetCodeCatalogEntry[] = [
    {
      frontendQuestionId: '1',
      title: 'Two Sum',
      titleSlug: 'two-sum',
      difficulty: 'EASY',
      track: 'JS',
      topicTags: [{ name: 'Array', slug: 'array' }],
      acRate: 53.5,
      isPaidOnly: false
    },
    {
      frontendQuestionId: '175',
      title: 'Combine Two Tables',
      titleSlug: 'combine-two-tables',
      difficulty: 'EASY',
      track: 'SQL',
      topicTags: [{ name: 'Database', slug: 'database' }],
      acRate: 76.1,
      isPaidOnly: false
    }
  ];

  let probeCalls = 0;
  let batchCalls = 0;
  const catalogPort: LeetCodeCatalogPort = {
    probeCatalog: async () => {
      probeCalls += 1;
      return {
        totalNum: remoteItems.length,
        latestFrontendId: remoteItems[0]?.frontendQuestionId ?? null
      };
    },
    fetchCatalogBatch: async (skip, limit) => {
      batchCalls += 1;
      return {
        totalNum: remoteItems.length,
        items: remoteItems.slice(skip, skip + limit)
      };
    }
  };

  const syncUseCase = new SyncLeetCodeCatalogUseCase(repo, catalogPort, 60_000, 1);

  const first = await syncUseCase.execute(false);
  assert.equal(first.synced, true);
  assert.equal(first.reason, 'updated');
  assert.equal(first.upsertedCount, 2);
  assert.equal(probeCalls, 1);
  assert.equal(batchCalls, 2);

  const fresh = await syncUseCase.execute(false);
  assert.equal(fresh.synced, false);
  assert.equal(fresh.reason, 'fresh_cache');
  assert.equal(probeCalls, 1);

  expireCheckTimestamp();
  const upToDate = await syncUseCase.execute(false);
  assert.equal(upToDate.synced, false);
  assert.equal(upToDate.reason, 'up_to_date');
  assert.equal(probeCalls, 2);
  assert.equal(batchCalls, 2);

  remoteItems = [
    {
      frontendQuestionId: '3000',
      title: 'New SQL Challenge',
      titleSlug: 'new-sql-challenge',
      difficulty: 'HARD',
      track: 'SQL',
      topicTags: [{ name: 'Database', slug: 'database' }],
      acRate: 41.2,
      isPaidOnly: false
    },
    ...remoteItems
  ];
  expireCheckTimestamp();
  const updated = await syncUseCase.execute(false);
  assert.equal(updated.synced, true);
  assert.equal(updated.upsertedCount, 3);
  assert.equal(updated.status.catalogCount, 3);
});

test('SyncLeetCodeCatalogUseCase continues syncing across batches even when remote caps page size below batchSize', async () => {
  const { repo, expireCheckTimestamp } = createInMemoryLeetCodeRepo();
  const remoteItems: LeetCodeCatalogEntry[] = Array.from({ length: 5 }, (_, index) => ({
    frontendQuestionId: String(index + 1),
    title: `Problem ${index + 1}`,
    titleSlug: `problem-${index + 1}`,
    difficulty: 'EASY',
    track: 'JS',
    topicTags: [{ name: 'Array', slug: 'array' }],
    acRate: 50,
    isPaidOnly: false
  }));

  const catalogPort: LeetCodeCatalogPort = {
    probeCatalog: async () => ({
      totalNum: remoteItems.length,
      latestFrontendId: '1'
    }),
    fetchCatalogBatch: async (skip) => ({
      totalNum: remoteItems.length,
      items: remoteItems.slice(skip, skip + 2)
    })
  };

  const syncUseCase = new SyncLeetCodeCatalogUseCase(repo, catalogPort, 60_000, 10);
  const result = await syncUseCase.execute(false);
  assert.equal(result.synced, true);
  assert.equal(result.upsertedCount, 5);
  assert.equal(result.status.catalogCount, 5);

  expireCheckTimestamp();
  const second = await syncUseCase.execute(false);
  assert.equal(second.synced, false);
  assert.equal(second.reason, 'up_to_date');
});

test('LeetCode HTTP endpoints enforce auth, sync catalog, add daily tasks, and update dashboard donuts', async () => {
  const { repo } = createInMemoryLeetCodeRepo();
  const remoteEntries: LeetCodeCatalogEntry[] = [
    {
      frontendQuestionId: '1',
      title: 'Two Sum',
      titleSlug: 'two-sum',
      difficulty: 'EASY',
      track: 'JS',
      topicTags: [{ name: 'Array', slug: 'array' }],
      acRate: 53.5,
      isPaidOnly: false
    },
    {
      frontendQuestionId: '176',
      title: 'Second Highest Salary',
      titleSlug: 'second-highest-salary',
      difficulty: 'MEDIUM',
      track: 'SQL',
      topicTags: [{ name: 'Database', slug: 'database' }],
      acRate: 41.8,
      isPaidOnly: false
    }
  ];

  const env: AppEnv = {
    port: 0,
    nodeEnv: 'development',
    appOrigin: 'http://localhost:4000',
    databaseUrl: '',
    allowedGoogleEmail: 'vyshnavpcnaravoor@gmail.com',
    googleClientId: 'mock-client',
    googleClientSecret: 'mock-secret',
    googleRedirectUri: 'http://localhost:4000/api/auth/google/callback',
    googleDriveFolderId: '',
    sessionSecret: 'leetcode-http-test-secret-key-01234'
  };
  const cipher = new AesGcmCipher(env.sessionSecret);
  const signer = new CookieSigner(env.sessionSecret);
  const user: User = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'vyshnavpcnaravoor@gmail.com',
    fullName: 'Vyshnav P C',
    avatarUrl: null,
    driveFolderId: null,
    createdAt: new Date(),
    updatedAt: new Date()
  };
  const session: AuthSession = {
    id: '22222222-2222-4222-8222-222222222222',
    userId: user.id,
    encryptedAccessToken: cipher.encrypt('access'),
    encryptedRefreshToken: cipher.encrypt('refresh'),
    accessTokenExpiresAt: new Date(Date.now() + 3600_000),
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + 86_400_000)
  };
  const users: UserRepository = {
    findById: async (id) => (id === user.id ? user : null),
    findByEmail: async () => user,
    upsertByEmail: async () => user,
    updateDriveFolderId: async () => {}
  };
  const authSessions: AuthSessionRepository = {
    create: async () => session,
    findActiveById: async (id) => (id === session.id ? session : null),
    updateAccessToken: async () => {},
    deleteById: async () => {}
  };

  const server = createAppServer({
    env,
    pool: null,
    databaseHealth: { checkConnectivity: async () => 'connected' },
    users,
    authSessions,
    leetcode: repo,
    leetcodeCatalog: {
      probeCatalog: async () => ({ totalNum: 2, latestFrontendId: '176' }),
      fetchCatalogBatch: async (skip, limit) => ({
        totalNum: 2,
        items: remoteEntries.slice(skip, skip + limit)
      })
    }
  });
  const cookie = `jobboard_sid=${encodeURIComponent(signer.sign(session.id))}`;

  await new Promise<void>((resolve) => server.listen(0, resolve));
  try {
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const baseUrl = `http://127.0.0.1:${address.port}`;

    const unauth = await fetch(`${baseUrl}/api/leetcode/dashboard`);
    assert.equal(unauth.status, 401);

    const syncRes = await fetch(`${baseUrl}/api/leetcode/sync`, {
      method: 'POST',
      headers: { Cookie: cookie }
    });
    assert.equal(syncRes.status, 200);

    const searchRes = await fetch(`${baseUrl}/api/leetcode/search?q=salary&track=SQL`, {
      headers: { Cookie: cookie }
    });
    assert.equal(searchRes.status, 200);
    const searchData = (await searchRes.json()) as LeetCodeSearchResponseDto;
    assert.equal(searchData.items.length, 1);
    assert.equal(searchData.items[0]?.titleSlug, 'second-highest-salary');

    const saveRes = await fetch(`${baseUrl}/api/leetcode/questions`, {
      method: 'POST',
      headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        titleSlug: 'second-highest-salary'
      })
    });
    assert.equal(saveRes.status, 201);
    const saved = (await saveRes.json()) as LeetCodeQuestionDto;
    assert.equal(saved.isDailyTaskToday, true);
    assert.equal(saved.urgency, 'TODAY');
    assert.equal(saved.track, 'SQL');

    const blockedSearchRes = await fetch(`${baseUrl}/api/leetcode/search?q=two`, {
      headers: { Cookie: cookie }
    });
    const blockedSearch = (await blockedSearchRes.json()) as LeetCodeSearchResponseDto;
    assert.equal(blockedSearch.activeUnsolvedQuestion?.titleSlug, 'second-highest-salary');

    const secondSaveBlocked = await fetch(`${baseUrl}/api/leetcode/questions`, {
      method: 'POST',
      headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ titleSlug: 'two-sum' })
    });
    assert.equal(secondSaveBlocked.status, 409);

    const completeRes = await fetch(`${baseUrl}/api/leetcode/questions/${saved.id}`, {
      method: 'PATCH',
      headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'SOLVED' })
    });
    assert.equal(completeRes.status, 200);

    const unblockedSearchRes = await fetch(`${baseUrl}/api/leetcode/search?q=two`, {
      headers: { Cookie: cookie }
    });
    const unblockedSearch = (await unblockedSearchRes.json()) as LeetCodeSearchResponseDto;
    assert.equal(unblockedSearch.activeUnsolvedQuestion, null);

    const dashboardRes = await fetch(`${baseUrl}/api/leetcode/dashboard`, {
      headers: { Cookie: cookie }
    });
    assert.equal(dashboardRes.status, 200);
    const dashboard = (await dashboardRes.json()) as LeetCodeDashboardDto;
    assert.equal(dashboard.sqlSolved.medium, 1);
    assert.equal(dashboard.sqlSolved.total, 1);
    assert.equal(dashboard.jsSolved.total, 0);
    assert.equal(dashboard.dailyTasks.length, 1);
    assert.equal(dashboard.dailyTasks[0]?.status, 'SOLVED');

    const deleteRes = await fetch(`${baseUrl}/api/leetcode/questions/${saved.id}`, {
      method: 'DELETE',
      headers: { Cookie: cookie }
    });
    assert.equal(deleteRes.status, 200);

    const importRes = await fetch(`${baseUrl}/api/leetcode/questions/import`, {
      method: 'POST',
      headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: [{ titleSlug: 'two-sum' }, { frontendQuestionId: '176' }]
      })
    });
    assert.equal(importRes.status, 200);
    const importResult = (await importRes.json()) as ImportSolvedLeetCodeQuestionsResultDto;
    assert.equal(importResult.importedCount, 2);

    const postImportDashRes = await fetch(`${baseUrl}/api/leetcode/dashboard`, {
      headers: { Cookie: cookie }
    });
    const postImportDash = (await postImportDashRes.json()) as LeetCodeDashboardDto;
    assert.equal(postImportDash.jsSolved.low, 1);
    assert.equal(postImportDash.sqlSolved.medium, 1);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('parseSolvedLeetCodeJson and ImportSolvedLeetCodeQuestionsUseCase deduplicate and cap batch size', async () => {
  const fromProblemsAll = parseSolvedLeetCodeJson(
    JSON.stringify({
      stat_status_pairs: [
        {
          stat: {
            question__title_slug: 'two-sum',
            question__title: 'Two Sum',
            frontend_question_id: 1
          },
          status: 'ac',
          difficulty: { level: 1 }
        },
        {
          stat: {
            question__title_slug: 'unsolved-q',
            frontend_question_id: 2
          },
          status: 'notac',
          difficulty: { level: 2 }
        },
        {
          stat: {
            question__title_slug: 'two-sum',
            frontend_question_id: 1
          },
          status: 'ac'
        }
      ]
    })
  );
  assert.equal(fromProblemsAll.length, 1);
  assert.equal(fromProblemsAll[0]?.titleSlug, 'two-sum');
  assert.equal(fromProblemsAll[0]?.difficulty, 'EASY');

  const fromUrls = parseSolvedLeetCodeJson(
    'https://leetcode.com/problems/combine-two-tables/\n176\ncombine-two-tables'
  );
  assert.equal(fromUrls.length, 2);

  const { repo } = createInMemoryLeetCodeRepo();
  const useCase = new ImportSolvedLeetCodeQuestionsUseCase(repo);
  const oversized = Array.from({ length: 251 }, (_, i) => ({
    titleSlug: `q-${i + 1}`
  }));
  await assert.rejects(
    () => useCase.execute('00000000-0000-4000-8000-000000000001', { items: oversized }),
    (error: unknown) => error instanceof DomainError && error.code === 'VALIDATION'
  );

  assert.equal(classifyLeetCodeUrgency('TODO', '2026-12-08', '2026-12-08').urgency, 'TODAY');
  assert.equal(classifyLeetCodeUrgency('ATTEMPTED', '2026-12-07', '2026-12-08').urgency, 'DELAYED');
  assert.equal(classifyLeetCodeUrgency('TODO', '2026-12-06', '2026-12-08').urgency, 'DELAYED');
  assert.equal(classifyLeetCodeUrgency('TODO', '2026-12-05', '2026-12-08').urgency, 'TOO_DELAYED');
  assert.equal(classifyLeetCodeUrgency('SOLVED', '2026-12-01', '2026-12-08').urgency, 'SOLVED');
});
