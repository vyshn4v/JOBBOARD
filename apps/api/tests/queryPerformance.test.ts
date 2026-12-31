import assert from 'node:assert/strict';
import test from 'node:test';
import type { Pool } from 'pg';
import { ValidateSessionUseCase } from '../src/application/useCases/auth/ValidateSessionUseCase.js';
import type { User } from '../src/domain/entities/User.js';
import type { AuthSessionRepository } from '../src/domain/repositories/AuthSessionRepository.js';
import type { UserRepository } from '../src/domain/repositories/UserRepository.js';
import { PgAuthSessionRepository } from '../src/infrastructure/db/repositories/PgAuthSessionRepository.js';
import { PgCompanyRepository } from '../src/infrastructure/db/repositories/PgCompanyRepository.js';
import { PgHackerNewsRepository } from '../src/infrastructure/db/repositories/PgHackerNewsRepository.js';
import { PgHrRepository } from '../src/infrastructure/db/repositories/PgHrRepository.js';
import { PgJobApplicationRepository } from '../src/infrastructure/db/repositories/PgJobApplicationRepository.js';
import { PgLeetCodeRepository } from '../src/infrastructure/db/repositories/PgLeetCodeRepository.js';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const SESSION_ID = '22222222-2222-4222-8222-222222222222';
const JOB_ID = '33333333-3333-4333-8333-333333333333';

function createUser(): User {
  const now = new Date('2026-01-01T00:00:00.000Z');
  return {
    id: USER_ID,
    email: 'vyshnavpcnaravoor@gmail.com',
    fullName: 'Vyshnav P C',
    avatarUrl: null,
    driveFolderId: null,
    createdAt: now,
    updatedAt: now
  };
}

test('ValidateSessionUseCase uses single joined lookup when repository supports it', async () => {
  const user = createUser();
  let joinedCalls = 0;
  let sessionCalls = 0;
  let userCalls = 0;

  const authSessions: AuthSessionRepository = {
    create: async () => {
      throw new Error('Not expected');
    },
    findActiveById: async () => {
      sessionCalls += 1;
      return null;
    },
    findActiveSessionWithUser: async (sessionId) => {
      joinedCalls += 1;
      return sessionId === SESSION_ID ? { sessionId, user } : null;
    },
    updateAccessToken: async () => undefined,
    deleteById: async () => undefined
  };

  const users: UserRepository = {
    findById: async () => {
      userCalls += 1;
      return user;
    },
    findByEmail: async () => null,
    upsertByEmail: async () => user,
    updateDriveFolderId: async () => undefined
  };

  const useCase = new ValidateSessionUseCase(authSessions, users, user.email);
  const validated = await useCase.execute(SESSION_ID);

  assert.equal(validated?.sessionId, SESSION_ID);
  assert.equal(validated?.user.id, USER_ID);
  assert.equal(joinedCalls, 1);
  assert.equal(sessionCalls, 0);
  assert.equal(userCalls, 0);
});

test('PgAuthSessionRepository.findActiveSessionWithUser joins users without encrypted tokens', async () => {
  const capturedQueries: Array<{ sql: string; params: unknown[] }> = [];
  const now = new Date('2026-01-01T00:00:00.000Z');
  const pool = {
    query: async (sql: string, params: unknown[] = []) => {
      capturedQueries.push({ sql, params });
      return {
        rows: [
          {
            session_id: SESSION_ID,
            user_id: USER_ID,
            email: 'vyshnavpcnaravoor@gmail.com',
            full_name: 'Vyshnav P C',
            avatar_url: null,
            drive_folder_id: null,
            user_created_at: now,
            user_updated_at: now
          }
        ]
      };
    }
  } as unknown as Pool;

  const repo = new PgAuthSessionRepository(pool);
  const result = await repo.findActiveSessionWithUser(SESSION_ID);

  assert.equal(result?.sessionId, SESSION_ID);
  assert.equal(result?.user.email, 'vyshnavpcnaravoor@gmail.com');
  assert.equal(capturedQueries.length, 1);
  assert.match(capturedQueries[0]!.sql, /INNER JOIN users/i);
  assert.equal(capturedQueries[0]!.sql.includes('encrypted_access_token'), false);
  assert.equal(capturedQueries[0]!.sql.includes('encrypted_refresh_token'), false);
  assert.deepEqual(capturedQueries[0]!.params, [SESSION_ID]);
});

test('PgLeetCodeRepository caches catalog tags until sync invalidates them', async () => {
  let tagQueries = 0;
  const searchQueries: Array<{ sql: string; params: unknown[] }> = [];
  const pool = {
    query: async (sql: string, params: unknown[] = []) => {
      if (sql.includes('jsonb_array_elements(c.topic_tags) AS t') && sql.includes('GROUP BY')) {
        tagQueries += 1;
        return {
          rows: [{ name: 'Dynamic Programming', slug: 'dynamic-programming', question_count: 687 }]
        };
      }
      if (sql.includes('FROM leetcode_catalog_meta')) {
        return {
          rows: [
            {
              catalog_count: 4138,
              remote_total: 4138,
              latest_frontend_id: '4138',
              last_checked_at: new Date(),
              last_synced_at: new Date()
            }
          ]
        };
      }
      if (sql.includes('FROM leetcode_catalog_questions c')) {
        searchQueries.push({ sql, params });
        return { rows: [] };
      }
      if (sql.includes('INSERT INTO leetcode_catalog_meta')) {
        return { rows: [] };
      }
      return { rows: [] };
    }
  } as unknown as Pool;

  const repo = new PgLeetCodeRepository(pool);
  const firstTags = await repo.listCatalogTags();
  firstTags[0]!.questionCount = 99999;
  const secondTags = await repo.listCatalogTags();

  assert.equal(tagQueries, 1);
  assert.equal(secondTags[0]!.questionCount, 687);

  await repo.searchCatalog(USER_ID, {
    tag: 'Dynamic Programming',
    page: 1,
    limit: 20,
    staleThresholdMs: 60_000
  });

  assert.equal(tagQueries, 1);
  assert.equal(searchQueries.length, 2);
  assert.match(searchQueries[0]!.sql, /c\.topic_tags @> \$\d+::jsonb/);
  assert.match(searchQueries[0]!.sql, /ORDER BY c\.frontend_question_num ASC NULLS LAST/);
  assert.equal(searchQueries[0]!.sql.includes('REGEXP_REPLACE'), false);
  assert.equal(searchQueries[0]!.sql.includes('OVER()'), false);
  assert.equal(searchQueries[0]!.params.includes('[{"slug":"dynamic-programming"}]'), true);
  assert.match(searchQueries[1]!.sql, /COUNT\(\*\)::int AS total_matches/);

  await repo.finalizeCatalogSync(4139, '4139');
  await repo.listCatalogTags();
  assert.equal(tagQueries, 2);
});

test('PgJobApplicationRepository detail query uses grouped HR count join', async () => {
  let capturedSql = '';
  const pool = {
    query: async (sql: string) => {
      capturedSql = sql;
      return { rows: [] };
    }
  } as unknown as Pool;

  const repo = new PgJobApplicationRepository(pool);
  const detail = await repo.findDetailById(USER_ID, JOB_ID);

  assert.equal(detail, null);
  assert.match(capturedSql, /GROUP BY jah2\.hr_contact_id/);
  assert.match(capturedSql, /COALESCE\(hr_counts\.application_count, 0\)/);
  assert.match(capturedSql, /COALESCE\(hr_counts\.cautious_application_count, 0\)/);
  assert.match(capturedSql, /FROM hr_contact_methods m/);
  assert.equal(capturedSql.includes('WHERE jah2.hr_contact_id = h.id'), false);
});

test('PgJobApplicationRepository.findCautiousMatches runs single parameterized query across archived rows', async () => {
  const capturedQueries: Array<{ sql: string; params: unknown[] }> = [];
  const pool = {
    query: async (sql: string, params: unknown[] = []) => {
      capturedQueries.push({ sql, params });
      return { rows: [] };
    }
  } as unknown as Pool;

  const repo = new PgJobApplicationRepository(pool);
  const hrId = '44444444-4444-4444-8444-444444444444';
  const matches = await repo.findCautiousMatches(USER_ID, {
    companyName: 'Stripe',
    hrIds: [hrId, 'not-a-uuid']
  });

  assert.deepEqual(matches, []);
  assert.equal(capturedQueries.length, 1);
  assert.match(capturedQueries[0]!.sql, /j\.cautioned_at IS NOT NULL/);
  assert.equal(capturedQueries[0]!.sql.includes('j.archived_at IS NULL'), false);
  assert.deepEqual(capturedQueries[0]!.params, [USER_ID, null, 'Stripe', [hrId]]);
});

test('PgHrRepository and PgCompanyRepository include cross-company application HR links', async () => {
  const hrQueries: Array<{ sql: string; params: unknown[] }> = [];
  const hrPool = {
    query: async (sql: string, params: unknown[] = []) => {
      hrQueries.push({ sql, params });
      return { rows: [] };
    }
  } as unknown as Pool;

  const companyId = '55555555-5555-4555-8555-555555555555';
  const hrId = '66666666-6666-4666-8666-666666666666';
  const hrRepo = new PgHrRepository(hrPool);

  await hrRepo.listByUser(USER_ID, { companyId, query: 'NextGen' });
  await hrRepo.findById(USER_ID, hrId);

  assert.equal(hrQueries.length, 2);
  assert.match(hrQueries[0]!.sql, /AS linked_companies/);
  assert.match(hrQueries[0]!.sql, /AS emails/);
  assert.match(hrQueries[0]!.sql, /AS phones/);
  assert.match(hrQueries[0]!.sql, /FROM hr_contact_methods hm_q/);
  assert.match(hrQueries[0]!.sql, /j_c\.company_id = \$2/);
  assert.match(hrQueries[0]!.sql, /c_q\.name ILIKE \$3/);
  assert.match(hrQueries[1]!.sql, /AS linked_applications/);
  assert.match(hrQueries[1]!.sql, /AS linked_companies/);
  assert.match(hrQueries[1]!.sql, /FROM hr_contact_methods m/);

  let companySql = '';
  const companyPool = {
    query: async (sql: string) => {
      companySql = sql;
      return { rows: [] };
    }
  } as unknown as Pool;

  await new PgCompanyRepository(companyPool).findById(USER_ID, companyId);
  assert.match(companySql, /COUNT\(DISTINCT h\.id\)::int/);
  assert.match(companySql, /j\.company_id = c\.id/);
  assert.match(companySql, /LEFT JOIN LATERAL/);
  assert.match(hrQueries[0]!.sql, /LEFT JOIN LATERAL/);

  const companyFilterQueries: string[] = [];
  const companyFilterPool = {
    query: async (sql: string) => {
      companyFilterQueries.push(sql);
      return { rows: [] };
    }
  } as unknown as Pool;
  const companyRepo = new PgCompanyRepository(companyFilterPool);
  await companyRepo.listByUser(USER_ID, { cautious: true, hasApplications: true, sort: 'cautious' });
  await companyRepo.listByUser(USER_ID, { cautious: false, hasApplications: false, sort: 'apps' });
  await companyRepo.listPageByUser(
    USER_ID,
    { cautious: true, sort: 'recent' },
    { page: 1, limit: 10 }
  );
  assert.match(companyFilterQueries[0]!, /EXISTS\s*\(\s*SELECT 1\s*FROM job_applications jc/);
  assert.match(companyFilterQueries[0]!, /jc\.cautioned_at IS NOT NULL/);
  assert.match(companyFilterQueries[0]!, /EXISTS\s*\(\s*SELECT 1\s*FROM job_applications ja/);
  assert.match(companyFilterQueries[0]!, /ORDER BY COALESCE\(app_counts\.cautious_application_count, 0\) DESC/);
  assert.match(companyFilterQueries[1]!, /NOT EXISTS\s*\(\s*SELECT 1\s*FROM job_applications jc/);
  assert.match(companyFilterQueries[1]!, /NOT EXISTS\s*\(\s*SELECT 1\s*FROM job_applications ja/);
  assert.match(companyFilterQueries[1]!, /ORDER BY COALESCE\(app_counts\.application_count, 0\) DESC/);
  assert.match(companyFilterQueries[2]!, /COUNT\(\*\)::int AS total_count/);
  assert.match(companyFilterQueries[3]!, /ORDER BY c\.created_at DESC/);
});

test('PgHackerNewsRepository.getDigestState aggregates all counts in one scan and avoids redundant sort', async () => {
  const capturedSql: string[] = [];
  const pool = {
    query: async (sql: string) => {
      capturedSql.push(sql);
      return { rows: [] };
    }
  } as unknown as Pool;

  const repo = new PgHackerNewsRepository(pool);
  await repo.getDigestState();
  await repo.listStoriesPage({ digest: 'UNREAD' }, { page: 1, limit: 20 });

  assert.equal((capturedSql[0] ?? '').match(/FROM hacker_news_stories/g)?.length, 1);
  assert.match(capturedSql[0] ?? '', /COUNT\(\*\) FILTER \(WHERE emailed_at IS NULL\)/);
  assert.match(capturedSql[0] ?? '', /COUNT\(\*\) FILTER \(WHERE read_at IS NULL\)/);
  assert.equal((capturedSql[2] ?? '').includes('hn_id DESC'), false);
});

test('PgLeetCodeRepository.listCatalogTags uses HashAggregate-friendly COUNT(*)', async () => {
  let capturedSql = '';
  const pool = {
    query: async (sql: string) => {
      capturedSql = sql;
      return { rows: [] };
    }
  } as unknown as Pool;

  await new PgLeetCodeRepository(pool).listCatalogTags();
  assert.match(capturedSql, /COUNT\(\*\)::int AS question_count/);
  assert.equal(capturedSql.includes('COUNT(DISTINCT'), false);
});
