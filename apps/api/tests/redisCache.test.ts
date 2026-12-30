import assert from 'node:assert/strict';
import net from 'node:net';
import test from 'node:test';
import type {
  CompanyDto,
  HrContactDto,
  InterviewQuestionDto,
  JobApplicationDetailDto,
  LeetCodeDashboardDto,
  LeetCodeQuestionDto,
  ResumeDto
} from '@jobboard/shared';
import {
  CACHE_TTLS,
  cacheKeys,
  cacheScopes
} from '../src/application/cache/cacheKeys.js';
import { LogoutUseCase } from '../src/application/useCases/auth/LogoutUseCase.js';
import { ResolveGoogleAccessTokenUseCase } from '../src/application/useCases/auth/ResolveGoogleAccessTokenUseCase.js';
import { ValidateSessionUseCase } from '../src/application/useCases/auth/ValidateSessionUseCase.js';
import {
  ListCompaniesUseCase,
  UpdateCompanyUseCase
} from '../src/application/useCases/companies/CompanyUseCases.js';
import { GetHealthStatusUseCase } from '../src/application/useCases/health/GetHealthStatusUseCase.js';
import {
  ListHrContactsUseCase,
  UpdateHrContactUseCase
} from '../src/application/useCases/hrs/HrUseCases.js';
import {
  CreateInterviewQuestionUseCase,
  ListInterviewQuestionsUseCase,
  ListInterviewTagsUseCase
} from '../src/application/useCases/interviewBank/InterviewBankUseCases.js';
import {
  FindCautiousMatchesUseCase,
  GetJobApplicationDetailUseCase,
  ListJobApplicationsUseCase,
  SetJobCautionUseCase
} from '../src/application/useCases/jobs/JobApplicationUseCases.js';
import {
  GetLeetCodeDashboardUseCase,
  ListLeetCodeTagsUseCase,
  SaveLeetCodeQuestionUseCase,
  SyncLeetCodeCatalogUseCase
} from '../src/application/useCases/leetcode/LeetCodeUseCases.js';
import {
  ListCitiesUseCase,
  ListCountriesUseCase,
  ListStatesUseCase
} from '../src/application/useCases/locations/LocationUseCases.js';
import { EnsureDriveFolderUseCase } from '../src/application/useCases/resumes/EnsureDriveFolderUseCase.js';
import {
  ListResumesUseCase,
  SetResumeArchiveUseCase
} from '../src/application/useCases/resumes/ResumeUseCases.js';
import { CreateWebsiteUseCase } from '../src/application/useCases/websites/WebsiteUseCases.js';
import type { User } from '../src/domain/entities/User.js';
import type { CachePort, CacheSetOptions } from '../src/domain/services/CachePort.js';
import {
  NoopCacheClient,
  RedisCacheClient
} from '../src/infrastructure/cache/RedisCacheClient.js';
import { AesGcmCipher } from '../src/infrastructure/security/AesGcmCipher.js';

interface RespFrame {
  args: string[];
  nextOffset: number;
}

function parseIncomingResp(buffer: Buffer, offset: number): RespFrame | null {
  if (offset >= buffer.length || buffer[offset] !== 0x2a) {
    return null;
  }
  const headerEnd = buffer.indexOf('\r\n', offset + 1);
  if (headerEnd === -1) {
    return null;
  }
  const argc = Number.parseInt(buffer.subarray(offset + 1, headerEnd).toString('ascii'), 10);
  let cursor = headerEnd + 2;
  const args: string[] = [];

  for (let i = 0; i < argc; i += 1) {
    if (cursor >= buffer.length || buffer[cursor] !== 0x24) {
      return null;
    }
    const lenEnd = buffer.indexOf('\r\n', cursor + 1);
    if (lenEnd === -1) {
      return null;
    }
    const byteLen = Number.parseInt(buffer.subarray(cursor + 1, lenEnd).toString('ascii'), 10);
    const start = lenEnd + 2;
    const end = start + byteLen;
    if (buffer.length < end + 2) {
      return null;
    }
    args.push(buffer.subarray(start, end).toString('utf8'));
    cursor = end + 2;
  }
  return { args, nextOffset: cursor };
}

function encodeBulk(value: string | null): Buffer {
  if (value === null) {
    return Buffer.from('$-1\r\n', 'utf8');
  }
  const buf = Buffer.from(value, 'utf8');
  return Buffer.concat([Buffer.from(`$${buf.length}\r\n`, 'utf8'), buf, Buffer.from('\r\n')]);
}

function encodeArray(items: string[]): Buffer {
  const parts: Buffer[] = [Buffer.from(`*${items.length}\r\n`, 'utf8')];
  for (const item of items) {
    parts.push(encodeBulk(item));
  }
  return Buffer.concat(parts);
}

function createFakeRedisServer(options: { password?: string; db?: number } = {}) {
  const strings = new Map<string, string>();
  const sets = new Map<string, Set<string>>();
  const ttls = new Map<string, number>();
  const commands: string[][] = [];

  const server = net.createServer((socket) => {
    let buffer: Buffer<ArrayBufferLike> = Buffer.alloc(0);
    socket.on('data', (chunk) => {
      buffer = buffer.length === 0 ? chunk : Buffer.concat([buffer, chunk]);
      let offset = 0;
      while (offset < buffer.length) {
        const frame = parseIncomingResp(buffer, offset);
        if (!frame) {
          break;
        }
        offset = frame.nextOffset;
        commands.push(frame.args);
        const cmd = (frame.args[0] ?? '').toUpperCase();

        if (cmd === 'PING') {
          socket.write('+PONG\r\n');
        } else if (cmd === 'AUTH') {
          const supplied = frame.args.length === 3 ? frame.args[2] : frame.args[1];
          if (options.password && supplied !== options.password) {
            socket.write('-ERR invalid password\r\n');
          } else {
            socket.write('+OK\r\n');
          }
        } else if (cmd === 'SELECT') {
          socket.write('+OK\r\n');
        } else if (cmd === 'SET') {
          const key = frame.args[1] ?? '';
          const value = frame.args[2] ?? '';
          strings.set(key, value);
          if (frame.args[3]?.toUpperCase() === 'EX' && frame.args[4]) {
            ttls.set(key, Number.parseInt(frame.args[4], 10));
          }
          socket.write('+OK\r\n');
        } else if (cmd === 'GET') {
          const key = frame.args[1] ?? '';
          const val = strings.get(key) ?? null;
          if (val !== null && val.includes('CHUNK_SPLIT')) {
            const full = encodeBulk(val);
            socket.write(full.subarray(0, 7));
            setTimeout(() => socket.write(full.subarray(7)), 5);
          } else {
            socket.write(encodeBulk(val));
          }
        } else if (cmd === 'SADD') {
          const key = frame.args[1] ?? '';
          const set = sets.get(key) ?? new Set<string>();
          let added = 0;
          for (const member of frame.args.slice(2)) {
            if (!set.has(member)) {
              set.add(member);
              added += 1;
            }
          }
          sets.set(key, set);
          socket.write(`:${added}\r\n`);
        } else if (cmd === 'EXPIRE') {
          const key = frame.args[1] ?? '';
          const ttl = Number.parseInt(frame.args[2] ?? '0', 10);
          ttls.set(key, ttl);
          socket.write(':1\r\n');
        } else if (cmd === 'SMEMBERS') {
          const key = frame.args[1] ?? '';
          socket.write(encodeArray(Array.from(sets.get(key) ?? [])));
        } else if (cmd === 'DEL') {
          let removed = 0;
          for (const key of frame.args.slice(1)) {
            if (strings.delete(key)) {
              removed += 1;
            }
            if (sets.delete(key)) {
              removed += 1;
            }
            ttls.delete(key);
          }
          socket.write(`:${removed}\r\n`);
        } else {
          socket.write(`-ERR unknown command ${cmd}\r\n`);
        }
      }
      buffer = offset >= buffer.length ? Buffer.alloc(0) : buffer.subarray(offset);
    });
  });

  return { server, strings, sets, ttls, commands };
}

function createInMemoryCache(): CachePort & { keys: () => string[] } {
  const store = new Map<string, unknown>();
  const scopeIndex = new Map<string, Set<string>>();

  return {
    keys: () => Array.from(store.keys()),
    async get<T>(key: string): Promise<T | null> {
      const fullKey = `JOBBOARD:${key}`;
      if (!store.has(fullKey)) {
        return null;
      }
      return structuredClone(store.get(fullKey)) as T;
    },
    async set<T>(key: string, value: T, options: CacheSetOptions): Promise<void> {
      const fullKey = `JOBBOARD:${key}`;
      store.set(fullKey, structuredClone(value));
      for (const scope of options.scopes ?? []) {
        const idx = `JOBBOARD:idx:${scope}`;
        const set = scopeIndex.get(idx) ?? new Set<string>();
        set.add(fullKey);
        scopeIndex.set(idx, set);
      }
    },
    async delete(key: string): Promise<void> {
      store.delete(`JOBBOARD:${key}`);
    },
    async invalidateScopes(scopes: readonly string[]): Promise<void> {
      for (const scope of scopes) {
        const idx = `JOBBOARD:idx:${scope}`;
        const members = scopeIndex.get(idx);
        if (members) {
          for (const key of members) {
            store.delete(key);
          }
          scopeIndex.delete(idx);
        }
      }
    },
    async checkConnectivity() {
      return 'connected' as const;
    },
    async close() {}
  };
}

test('RedisCacheClient enforces JOBBOARD prefix, handles UTF-8/chunked RESP2, auth/select, and deletes keys on scope invalidation', async () => {
  const fake = createFakeRedisServer({ password: 'secret-pass', db: 2 });
  await new Promise<void>((resolve) => fake.server.listen(0, '127.0.0.1', resolve));
  const address = fake.server.address();
  assert.ok(address && typeof address === 'object');

  const client = new RedisCacheClient(
    `redis://:secret-pass@127.0.0.1:${address.port}/2`,
    'JOBBOARD',
    1000
  );

  try {
    assert.equal(await client.checkConnectivity(), 'connected');
    assert.ok(fake.commands.some((c) => c[0] === 'AUTH' && c[1] === 'secret-pass'));
    assert.ok(fake.commands.some((c) => c[0] === 'SELECT' && c[1] === '2'));

    const payload = { note: 'CHUNK_SPLIT — Engineer • Bengaluru 🚀' };
    await client.set('u:u1:jobs:detail:j1', payload, {
      ttlSeconds: CACHE_TTLS.workspace,
      scopes: [cacheScopes.jobs('u1')]
    });

    assert.equal(fake.strings.has('JOBBOARD:u:u1:jobs:detail:j1'), true);
    assert.equal(fake.sets.has('JOBBOARD:idx:u:u1:jobs'), true);
    assert.equal(fake.ttls.get('JOBBOARD:u:u1:jobs:detail:j1'), CACHE_TTLS.workspace);
    assert.equal(fake.ttls.get('JOBBOARD:idx:u:u1:jobs'), CACHE_TTLS.workspace);

    for (const key of [...fake.strings.keys(), ...fake.sets.keys()]) {
      assert.equal(key.startsWith('JOBBOARD:'), true);
    }

    const roundTripped = await client.get<typeof payload>('u:u1:jobs:detail:j1');
    assert.deepEqual(roundTripped, payload);

    await client.invalidateScopes([cacheScopes.jobs('u1')]);
    assert.equal(fake.strings.size, 0);
    assert.equal(fake.sets.size, 0);
    assert.equal(await client.get('u:u1:jobs:detail:j1'), null);
  } finally {
    await client.close();
    await new Promise<void>((resolve) => fake.server.close(() => resolve()));
  }
});

test('RedisCacheClient degrades gracefully when unreachable and NoopCacheClient reports not_configured', async () => {
  const noop = new NoopCacheClient();
  assert.equal(await noop.checkConnectivity(), 'not_configured');
  assert.equal(await noop.get('missing'), null);
  await noop.set('k', { a: 1 }, { ttlSeconds: 60 });
  await noop.invalidateScopes(['s']);

  const health = await new GetHealthStatusUseCase(
    { checkConnectivity: async () => 'connected' },
    () => ({ rssMb: 50, heapUsedMb: 10, uptimeSeconds: 1 }),
    noop
  ).execute();
  assert.equal(health.status, 'ok');
  assert.equal(health.redis, 'not_configured');

  const broken = new RedisCacheClient('redis://127.0.0.1:1', 'JOBBOARD', 100);
  try {
    assert.equal(await broken.get('any'), null);
    await broken.set('any', { ok: true }, { ttlSeconds: 60 });
    await broken.invalidateScopes(['any']);
    assert.equal(await broken.checkConnectivity(), 'error');
  } finally {
    await broken.close();
  }
});

test('Use cases cache targeted reads under JOBBOARD keys and remove stale entries on mutations', async () => {
  const cache = createInMemoryCache();
  const user: User = {
    id: 'u1',
    email: 'vyshnavpcnaravoor@gmail.com',
    fullName: 'Vyshnav',
    avatarUrl: null,
    driveFolderId: null,
    createdAt: new Date('2026-12-01T00:00:00.000Z'),
    updatedAt: new Date('2026-12-01T00:00:00.000Z')
  };

  let sessionLookups = 0;
  const authSessions = {
    create: async () => {
      throw new Error('unused');
    },
    findActiveById: async () => null,
    findActiveSessionWithUser: async (sessionId: string) => {
      sessionLookups += 1;
      return { sessionId, user: { ...user } };
    },
    updateAccessToken: async () => {},
    deleteById: async () => {}
  };
  const users = {
    findById: async () => ({ ...user }),
    findByEmail: async () => user,
    upsertByEmail: async () => user,
    updateDriveFolderId: async (_uid: string, folderId: string) => {
      user.driveFolderId = folderId;
    }
  };

  const validateSession = new ValidateSessionUseCase(authSessions, users, user.email, cache);
  const firstSession = await validateSession.execute('s1');
  const secondSession = await validateSession.execute('s1');
  assert.equal(sessionLookups, 1);
  assert.equal(secondSession?.user.createdAt instanceof Date, true);
  assert.equal(firstSession?.user.email, secondSession?.user.email);
  assert.equal(cache.keys().includes(`JOBBOARD:${cacheKeys.authSession('s1')}`), true);

  const ensureFolder = new EnsureDriveFolderUseCase(
    users,
    {
      ensureResumesFolder: async () => 'drive-folder-9',
      createResumableUploadUrl: async () => '',
      getFileMetadata: async () => {
        throw new Error('unused');
      }
    },
    new ResolveGoogleAccessTokenUseCase(
      {
        create: async () => {
          throw new Error('unused');
        },
        findActiveById: async () => ({
          id: 's1',
          userId: 'u1',
          encryptedAccessToken: new AesGcmCipher('sec').encrypt('tok'),
          encryptedRefreshToken: null,
          accessTokenExpiresAt: new Date(Date.now() + 3600_000),
          createdAt: new Date(),
          expiresAt: new Date(Date.now() + 3600_000)
        }),
        updateAccessToken: async () => {},
        deleteById: async () => {}
      },
      {
        buildAuthorizationUrl: () => '',
        exchangeCode: async () => ({ accessToken: '', refreshToken: null, expiresInSeconds: 1 }),
        refreshAccessToken: async () => ({ accessToken: '', expiresInSeconds: 1 }),
        fetchUserProfile: async () => ({ email: user.email, emailVerified: true, name: null, picture: null })
      },
      new AesGcmCipher('sec')
    ),
    '',
    'JOBBOARD Resumes',
    cache
  );
  await ensureFolder.ensure('u1', 's1');
  assert.equal(cache.keys().includes(`JOBBOARD:${cacheKeys.authSession('s1')}`), false);

  await validateSession.execute('s1');
  assert.equal(sessionLookups, 2);
  await new LogoutUseCase(authSessions, cache).execute('s1');
  assert.equal(cache.keys().includes(`JOBBOARD:${cacheKeys.authSession('s1')}`), false);

  const company: CompanyDto = {
    id: 'c1', name: 'Stripe', industry: null, location: null, notes: null, websites: [],
    hrCount: 0, applicationCount: 1, cautiousApplicationCount: 0, archivedAt: null,
    createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z'
  };
  const hr: HrContactDto = {
    id: 'h1', companyId: 'c1', companyName: 'Stripe', fullName: 'Ava', email: null, phone: null,
    linkedinUrl: null, roleTitle: null, notes: null, applicationCount: 1, cautiousApplicationCount: 0,
    archivedAt: null, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z'
  };
  const resume: ResumeDto = {
    id: 'r1', title: 'CV', version: 1, fileName: 'cv.pdf', mimeType: 'application/pdf',
    fileSizeBytes: 100, driveFileId: null, driveUrl: 'https://drive.google.com/file/d/1/view',
    applicationCount: 1, archivedAt: null, createdAt: '2026-12-01T00:00:00.000Z'
  };
  const jobDetail: JobApplicationDetailDto = {
    id: 'j1', jobTitle: 'Engineer', jobUrl: null, status: 'APPLIED', appliedAt: '2026-12-01',
    workMode: null, salaryRange: null, location: null, notes: null,
    company: { id: 'c1', name: 'Stripe', industry: null, location: null, notes: null, websites: [], cautiousApplicationCount: 0 },
    selectedWebsite: null, hrContacts: [hr], resume, statusHistory: [], cautionedAt: null, cautionReason: null,
    archivedAt: null, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z'
  };

  let jobListCalls = 0;
  let companyListCalls = 0;
  let hrListCalls = 0;
  let resumeListCalls = 0;
  let cautionCalls = 0;

  const jobsRepo = {
    listByUser: async () => { jobListCalls += 1; return []; },
    listPageByUser: async () => ({ items: [], total: 0, page: 1, limit: 10, totalPages: 1 }),
    findDetailById: async () => jobDetail,
    findCautiousMatches: async () => { cautionCalls += 1; return []; },
    createAtomic: async () => jobDetail,
    updateStatus: async () => jobDetail,
    addNote: async () => jobDetail,
    update: async () => jobDetail,
    updateDraft: async () => jobDetail,
    promoteDraft: async () => jobDetail,
    setCaution: async () => jobDetail,
    setArchived: async () => jobDetail,
    deleteDraftById: async () => true,
    autoRejectStale: async () => ({ updatedCount: 0, affectedUserIds: [] })
  };
  const companiesRepo = {
    listByUser: async () => { companyListCalls += 1; return [company]; },
    listPageByUser: async () => ({ items: [company], total: 1, page: 1, limit: 10, totalPages: 1 }),
    findById: async () => company,
    create: async () => company,
    update: async () => company,
    setArchived: async () => company
  };
  const hrsRepo = {
    listByUser: async () => { hrListCalls += 1; return [hr]; },
    listPageByUser: async () => ({ items: [hr], total: 1, page: 1, limit: 10, totalPages: 1 }),
    findById: async () => hr,
    create: async () => hr,
    update: async () => hr,
    setArchived: async () => hr
  };
  const resumesRepo = {
    listByUser: async () => { resumeListCalls += 1; return [resume]; },
    listPageByUser: async () => ({ items: [resume], total: 1, page: 1, limit: 10, totalPages: 1 }),
    findById: async () => resume,
    getMaxVersionByBaseFileName: async () => 1,
    create: async () => resume,
    setArchived: async () => resume
  };
  const websitesRepo = {
    listByUser: async () => [],
    createForCompany: async () => ({ id: 'w1', companyId: 'c1', url: 'https://stripe.com', label: 'main', isPrimary: true, createdAt: '' }),
    delete: async () => true
  };

  await new ListJobApplicationsUseCase(jobsRepo, cache).execute('u1');
  await new ListJobApplicationsUseCase(jobsRepo, cache).execute('u1');
  await new GetJobApplicationDetailUseCase(jobsRepo, cache).execute('u1', 'j1');
  await new FindCautiousMatchesUseCase(jobsRepo, cache).execute('u1', { companyId: 'c1' });
  await new FindCautiousMatchesUseCase(jobsRepo, cache).execute('u1', { companyId: 'c1' });
  await new ListCompaniesUseCase(companiesRepo, cache).execute('u1');
  await new ListHrContactsUseCase(hrsRepo, cache).execute('u1');
  await new ListResumesUseCase(resumesRepo, cache).execute('u1');
  assert.equal(jobListCalls, 1);
  assert.equal(cautionCalls, 1);
  assert.equal(companyListCalls, 1);
  assert.equal(hrListCalls, 1);
  assert.equal(resumeListCalls, 1);

  await new SetJobCautionUseCase(jobsRepo, cache).execute('u1', 'j1', true, 'Unhealthy');
  assert.equal(cache.keys().length, 0);

  await new ListCompaniesUseCase(companiesRepo, cache).execute('u1');
  await new ListJobApplicationsUseCase(jobsRepo, cache).execute('u1');
  await new ListHrContactsUseCase(hrsRepo, cache).execute('u1');
  await new UpdateCompanyUseCase(companiesRepo, cache).execute('u1', 'c1', { name: 'Stripe Inc' });
  assert.equal(cache.keys().length, 0);

  await new ListCompaniesUseCase(companiesRepo, cache).execute('u1');
  await new ListJobApplicationsUseCase(jobsRepo, cache).execute('u1');
  await new CreateWebsiteUseCase(websitesRepo, cache).execute('u1', 'c1', { url: 'https://stripe.com/jobs' });
  assert.equal(cache.keys().length, 0);

  await new ListHrContactsUseCase(hrsRepo, cache).execute('u1');
  await new ListCompaniesUseCase(companiesRepo, cache).execute('u1');
  await new ListJobApplicationsUseCase(jobsRepo, cache).execute('u1');
  await new UpdateHrContactUseCase(hrsRepo, cache).execute('u1', 'h1', { fullName: 'Ava R' });
  assert.equal(cache.keys().length, 0);

  await new ListResumesUseCase(resumesRepo, cache).execute('u1');
  await new ListJobApplicationsUseCase(jobsRepo, cache).execute('u1');
  await new SetResumeArchiveUseCase(resumesRepo, cache).execute('u1', 'r1', true);
  assert.equal(cache.keys().length, 0);

  let lcTagCalls = 0;
  let lcDashCalls = 0;
  const lcDashboard: LeetCodeDashboardDto = {
    jsSolved: { low: 0, medium: 0, high: 0, total: 0 },
    sqlSolved: { low: 0, medium: 0, high: 0, total: 0 },
    totalInBoard: 0,
    dailyTasks: [],
    syncStatus: { catalogCount: 1, remoteTotal: 1, latestFrontendId: '1', lastCheckedAt: null, lastSyncedAt: null, isStale: false }
  };
  const lcQuestion: LeetCodeQuestionDto = {
    id: 'q1', frontendQuestionId: '1', title: 'Two Sum', titleSlug: 'two-sum',
    difficulty: 'EASY', track: 'JS', topicTags: [], acRate: 50, isPaidOnly: false,
    status: 'TODO', dailyTaskDate: null, isDailyTaskToday: true,
    assignedDate: '2026-12-28', delayDays: 0, urgency: 'TODAY',
    solvedAt: null, notes: null, createdAt: '', updatedAt: ''
  };
  const lcRepo = {
    getCatalogSyncStatus: async () => lcDashboard.syncStatus,
    touchCatalogChecked: async () => {},
    upsertCatalogBatch: async () => 1,
    finalizeCatalogSync: async () => {},
    listCatalogTags: async () => { lcTagCalls += 1; return [{ name: 'Array', slug: 'array', questionCount: 10 }]; },
    searchCatalog: async () => { throw new Error('unused'); },
    findCatalogBySlug: async () => null,
    findActiveUnsolvedQuestion: async () => null,
    getDashboard: async () => { lcDashCalls += 1; return lcDashboard; },
    listBoard: async () => [],
    listBoardPage: async () => ({ items: [], total: 0, page: 1, limit: 10, totalPages: 1 }),
    upsertBoardQuestion: async () => lcQuestion,
    importSolvedQuestions: async () => ({ importedCount: 0, unmatchedItems: [] }),
    updateBoardQuestion: async () => null,
    deleteBoardQuestion: async () => true
  };
  await new ListLeetCodeTagsUseCase(lcRepo, cache).execute();
  await new ListLeetCodeTagsUseCase(lcRepo, cache).execute();
  await new GetLeetCodeDashboardUseCase(lcRepo, undefined, cache).execute('u1');
  await new GetLeetCodeDashboardUseCase(lcRepo, undefined, cache).execute('u1');
  assert.equal(lcTagCalls, 1);
  assert.equal(lcDashCalls, 1);

  await new SaveLeetCodeQuestionUseCase(lcRepo, cache).execute('u1', { titleSlug: 'two-sum', title: 'Two Sum' });
  await new GetLeetCodeDashboardUseCase(lcRepo, undefined, cache).execute('u1');
  assert.equal(lcDashCalls, 2);
  assert.equal(lcTagCalls, 1);

  await new SyncLeetCodeCatalogUseCase(
    lcRepo,
    {
      probeCatalog: async () => ({ totalNum: 2, latestFrontendId: '2' }),
      fetchCatalogBatch: async () => ({ totalNum: 2, items: [] })
    },
    undefined,
    undefined,
    cache
  ).execute(true);
  await new ListLeetCodeTagsUseCase(lcRepo, cache).execute();
  assert.equal(lcTagCalls, 2);

  let ivListCalls = 0;
  let ivTagCalls = 0;
  const ivQuestion: InterviewQuestionDto = {
    id: 'iq1', title: 'Explain event loop', promptDetails: null, difficulty: 'MEDIUM',
    tags: [], solutionMarkdown: null, solutionProvider: null, solutionModel: null,
    solutionGeneratedAt: null, createdAt: '', updatedAt: ''
  };
  const ivRepo = {
    listByUser: async () => { ivListCalls += 1; return { items: [ivQuestion], totalCount: 1, solvedCount: 0, tags: [] }; },
    listTagsByUser: async () => { ivTagCalls += 1; return []; },
    findById: async () => ivQuestion,
    create: async () => ivQuestion,
    update: async () => ivQuestion,
    delete: async () => true,
    saveSolution: async () => ivQuestion
  };
  await new ListInterviewQuestionsUseCase(ivRepo, cache).execute('u1');
  await new ListInterviewQuestionsUseCase(ivRepo, cache).execute('u1');
  await new ListInterviewTagsUseCase(ivRepo, cache).execute('u1');
  await new ListInterviewTagsUseCase(ivRepo, cache).execute('u1');
  assert.equal(ivListCalls, 1);
  assert.equal(ivTagCalls, 1);
  await new CreateInterviewQuestionUseCase(ivRepo, cache).execute('u1', { title: 'Closures', tags: [] });
  await new ListInterviewQuestionsUseCase(ivRepo, cache).execute('u1');
  assert.equal(ivListCalls, 2);

  let countryCalls = 0;
  let stateCalls = 0;
  let cityCalls = 0;
  const locPort = {
    listCountries: async () => { countryCalls += 1; return [{ name: 'India', iso2: 'IN' }]; },
    listStates: async () => { stateCalls += 1; return [{ name: 'Karnataka', iso2: 'KA' }]; },
    listCities: async () => { cityCalls += 1; return [{ name: 'Bengaluru' }]; }
  };
  await new ListCountriesUseCase(locPort, cache).execute();
  await new ListCountriesUseCase(locPort, cache).execute();
  await new ListStatesUseCase(locPort, cache).execute('in');
  await new ListStatesUseCase(locPort, cache).execute('IN');
  await new ListCitiesUseCase(locPort, cache).execute('in', 'ka');
  await new ListCitiesUseCase(locPort, cache).execute('IN', 'KA');
  assert.equal(countryCalls, 1);
  assert.equal(stateCalls, 1);
  assert.equal(cityCalls, 1);
});
