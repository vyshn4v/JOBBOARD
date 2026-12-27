import assert from 'node:assert/strict';
import test from 'node:test';
import type { Pool } from 'pg';
import { ValidateSessionUseCase } from '../src/application/useCases/auth/ValidateSessionUseCase.js';
import type { User } from '../src/domain/entities/User.js';
import type { AuthSessionRepository } from '../src/domain/repositories/AuthSessionRepository.js';
import type { UserRepository } from '../src/domain/repositories/UserRepository.js';
import { PgAuthSessionRepository } from '../src/infrastructure/db/repositories/PgAuthSessionRepository.js';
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
  assert.equal(searchQueries.length, 1);
  assert.match(searchQueries[0]!.sql, /c\.topic_tags @> \$\d+::jsonb/);
  assert.match(searchQueries[0]!.sql, /ORDER BY c\.frontend_question_num ASC NULLS LAST/);
  assert.equal(searchQueries[0]!.sql.includes('REGEXP_REPLACE'), false);
  assert.equal(searchQueries[0]!.params.includes('[{"slug":"dynamic-programming"}]'), true);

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
  assert.equal(capturedSql.includes('WHERE jah2.hr_contact_id = h.id'), false);
});
