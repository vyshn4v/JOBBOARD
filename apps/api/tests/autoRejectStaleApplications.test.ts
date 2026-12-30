import assert from 'node:assert/strict';
import test from 'node:test';
import type { Pool, PoolClient } from 'pg';
import { cacheScopes } from '../src/application/cache/cacheKeys.js';
import {
  AutoRejectStaleApplicationsUseCase,
  ListJobApplicationsUseCase,
  STALE_APPLICATION_DAYS
} from '../src/application/useCases/jobs/JobApplicationUseCases.js';
import { DomainError } from '../src/domain/errors/DomainError.js';
import type {
  JobApplicationRepository,
  StaleRejectionResult
} from '../src/domain/repositories/JobApplicationRepository.js';
import type { CachePort } from '../src/domain/services/CachePort.js';
import { PgJobApplicationRepository } from '../src/infrastructure/db/repositories/PgJobApplicationRepository.js';
import { StaleApplicationScheduler } from '../src/infrastructure/jobs/StaleApplicationScheduler.js';

const USER_1 = '11111111-1111-4111-8111-111111111111';
const USER_2 = '22222222-2222-4222-8222-222222222222';

function createFakeCache() {
  const store = new Map<string, unknown>();
  const invalidated: string[][] = [];
  const cache: CachePort = {
    async get<T>(key: string): Promise<T | null> {
      return store.has(key) ? (structuredClone(store.get(key)) as T) : null;
    },
    async set<T>(key: string, value: T): Promise<void> {
      store.set(key, structuredClone(value));
    },
    async delete(key: string): Promise<void> {
      store.delete(key);
    },
    async invalidateScopes(scopes: readonly string[]): Promise<void> {
      invalidated.push([...scopes]);
      store.clear();
    },
    async checkConnectivity() {
      return 'connected' as const;
    },
    async close() {}
  };
  return { cache, store, invalidated };
}

function createStubJobsRepo(
  onAutoReject: (olderThanDays: number, userId?: string) => Promise<StaleRejectionResult>,
  onList?: () => Promise<void>
): JobApplicationRepository {
  return {
    listByUser: async () => {
      await onList?.();
      return [];
    },
    listPageByUser: async (_uid, _filters, pagination) => {
      await onList?.();
      return { items: [], total: 0, page: pagination.page, limit: pagination.limit, totalPages: 1 };
    },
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
    autoRejectStale: onAutoReject
  };
}

test('AutoRejectStaleApplicationsUseCase uses 60 days by default and invalidates only affected user scopes', async () => {
  const { cache, invalidated } = createFakeCache();
  const calls: Array<{ days: number; userId: string | undefined }> = [];
  const jobs = createStubJobsRepo(async (days, userId) => {
    calls.push({ days, userId });
    if (userId === USER_2) {
      return { updatedCount: 0, affectedUserIds: [] };
    }
    return { updatedCount: 2, affectedUserIds: [USER_1, USER_2] };
  });

  const useCase = new AutoRejectStaleApplicationsUseCase(jobs, cache);
  const firstResult = await useCase.execute();
  assert.equal(STALE_APPLICATION_DAYS, 60);
  assert.deepEqual(firstResult, { updatedCount: 2, affectedUserIds: [USER_1, USER_2] });
  assert.deepEqual(calls[0], { days: 60, userId: undefined });
  assert.deepEqual(invalidated, [
    [
      cacheScopes.jobs(USER_1),
      cacheScopes.companies(USER_1),
      cacheScopes.hrs(USER_1),
      cacheScopes.resumes(USER_1),
      cacheScopes.jobs(USER_2),
      cacheScopes.companies(USER_2),
      cacheScopes.hrs(USER_2),
      cacheScopes.resumes(USER_2)
    ]
  ]);

  const noOpResult = await useCase.execute(USER_2);
  assert.deepEqual(noOpResult, { updatedCount: 0, affectedUserIds: [] });
  assert.deepEqual(calls[1], { days: 60, userId: USER_2 });
  assert.equal(invalidated.length, 1);

  const invalidUseCase = new AutoRejectStaleApplicationsUseCase(jobs, cache, 0);
  await assert.rejects(
    () => invalidUseCase.execute(),
    (err) => err instanceof DomainError && err.code === 'VALIDATION'
  );
});

test('ListJobApplicationsUseCase does not trigger stale auto-rejection on read requests', async () => {
  const { cache } = createFakeCache();
  let sweepCalls = 0;
  let listCalls = 0;
  const jobs = createStubJobsRepo(
    async () => {
      sweepCalls += 1;
      return { updatedCount: 0, affectedUserIds: [] };
    },
    async () => {
      listCalls += 1;
    }
  );
  const listJobs = new ListJobApplicationsUseCase(jobs, cache);

  await listJobs.execute(USER_1);
  await listJobs.execute(USER_1, { draft: 'true' });
  await listJobs.execute(USER_1, { page: '1', limit: '10' });
  assert.equal(sweepCalls, 0);
  assert.equal(listCalls, 3);
});

test('PgJobApplicationRepository.autoRejectStale uses atomic FOR UPDATE CTE targeting only open live applications', async () => {
  const executed: Array<{ sql: string; params: unknown[] | undefined }> = [];
  let released = false;
  const client = {
    async query(sql: string, params?: unknown[]) {
      executed.push({ sql, params });
      if (sql.includes('WITH candidates AS')) {
        return {
          rows: [
            { id: 'app-1', user_id: USER_1 },
            { id: 'app-2', user_id: USER_1 },
            { id: 'app-3', user_id: USER_2 }
          ]
        };
      }
      return { rows: [] };
    },
    release() {
      released = true;
    }
  } as unknown as PoolClient;

  const pool = {
    async connect() {
      return client;
    }
  } as unknown as Pool;

  const repo = new PgJobApplicationRepository(pool);

  const invalidUuidResult = await repo.autoRejectStale(60, 'not-a-uuid');
  assert.deepEqual(invalidUuidResult, { updatedCount: 0, affectedUserIds: [] });
  assert.equal(executed.length, 0);

  await assert.rejects(
    () => repo.autoRejectStale(-5),
    (err) => err instanceof DomainError && err.code === 'VALIDATION'
  );
  await assert.rejects(
    () => repo.autoRejectStale(60.5),
    (err) => err instanceof DomainError && err.code === 'VALIDATION'
  );

  const result = await repo.autoRejectStale(60, USER_1);
  assert.deepEqual(result, { updatedCount: 3, affectedUserIds: [USER_1, USER_2] });
  assert.equal(released, true);
  assert.equal(executed[0]?.sql, 'BEGIN');
  assert.equal(executed[executed.length - 1]?.sql, 'COMMIT');

  const cteQuery = executed.find((entry) => entry.sql.includes('WITH candidates AS'));
  assert.ok(cteQuery);
  assert.deepEqual(cteQuery.params, [60, USER_1]);
  assert.match(cteQuery.sql, /FROM job_applications/);
  assert.equal(cteQuery.sql.includes('job_application_drafts'), false);
  assert.match(cteQuery.sql, /status NOT IN \('REJECTED', 'WITHDRAWN'\)/);
  assert.match(cteQuery.sql, /archived_at IS NULL/);
  assert.match(cteQuery.sql, /applied_at < \(CURRENT_DATE - \$1::int\)/);
  assert.match(cteQuery.sql, /FOR UPDATE/);
  assert.match(cteQuery.sql, /SET status = 'REJECTED', updated_at = NOW\(\)/);
  assert.match(cteQuery.sql, /INSERT INTO application_status_history/);
});

test('StaleApplicationScheduler runs once per day between 02:00 and 04:00 local time with overlap guard and error cooldown', async () => {
  const logs: string[] = [];
  const firstTick = { release: () => {} };
  let calls = 0;
  let currentNow = new Date('2026-12-30T20:29:00.000Z');

  const jobs = createStubJobsRepo(async () => {
    calls += 1;
    if (calls === 1) {
      await new Promise<void>((resolve) => {
        firstTick.release = resolve;
      });
      return { updatedCount: 2, affectedUserIds: [USER_1] };
    }
    if (calls === 2) {
      throw new Error('db unavailable');
    }
    return { updatedCount: 0, affectedUserIds: [] };
  });

  const scheduler = new StaleApplicationScheduler(
    new AutoRejectStaleApplicationsUseCase(jobs),
    {
      timeZone: 'Asia/Kolkata',
      nowFn: () => currentNow,
      onLog: (line) => logs.push(line)
    }
  );

  scheduler.start();
  await Promise.resolve();
  assert.equal(calls, 0);

  currentNow = new Date('2026-12-30T22:30:00.000Z');
  await scheduler.tick();
  assert.equal(calls, 0);

  currentNow = new Date('2026-12-30T20:30:00.000Z');
  const firstRun = scheduler.tick();
  await Promise.resolve();
  await scheduler.tick();
  assert.equal(calls, 1);

  firstTick.release();
  await firstRun;
  assert.deepEqual(logs, ['Auto-rejected 2 stale job application(s).']);

  currentNow = new Date('2026-12-30T21:45:00.000Z');
  await scheduler.tick();
  assert.equal(calls, 1);

  currentNow = new Date('2026-12-31T20:45:00.000Z');
  await scheduler.tick();
  assert.equal(calls, 2);
  assert.equal(logs[1], 'Stale application auto-rejection error: db unavailable');

  currentNow = new Date('2026-12-31T20:50:00.000Z');
  await scheduler.tick();
  assert.equal(calls, 2);

  currentNow = new Date('2026-12-31T21:00:00.000Z');
  await scheduler.tick();
  assert.equal(calls, 3);
  assert.equal(logs.length, 2);

  currentNow = new Date('2026-12-31T22:00:00.000Z');
  await scheduler.tick();
  assert.equal(calls, 3);

  scheduler.stop();
});
