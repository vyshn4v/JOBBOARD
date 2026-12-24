import assert from 'node:assert/strict';
import test from 'node:test';
import type {
  InterviewAiStatusDto,
  InterviewQuestionDto,
  InterviewQuestionListResponseDto,
  InterviewTagOptionDto
} from '@jobboard/shared';
import type { AuthSession } from '../src/domain/entities/AuthSession.js';
import type { User } from '../src/domain/entities/User.js';
import type {
  CreateInterviewQuestionParams,
  InterviewQuestionListData,
  InterviewQuestionListFilters,
  InterviewQuestionRepository,
  SaveInterviewSolutionParams,
  UpdateInterviewQuestionParams
} from '../src/domain/repositories/InterviewQuestionRepository.js';
import type { AuthSessionRepository } from '../src/domain/repositories/AuthSessionRepository.js';
import type { UserRepository } from '../src/domain/repositories/UserRepository.js';
import type { InterviewAiPort } from '../src/domain/services/InterviewAiPort.js';
import type { AppEnv } from '../src/infrastructure/config/env.js';
import { AesGcmCipher } from '../src/infrastructure/security/AesGcmCipher.js';
import { CookieSigner } from '../src/infrastructure/security/CookieSigner.js';
import { createAppServer } from '../src/interfaces/http/server.js';

function createInMemoryInterviewRepo(): InterviewQuestionRepository {
  const store = new Map<string, InterviewQuestionDto>();
  let sequence = 0;

  const computeTagCounts = (): InterviewTagOptionDto[] => {
    const counts = new Map<string, InterviewTagOptionDto>();
    for (const item of store.values()) {
      for (const tag of item.tags) {
        const existing = counts.get(tag.slug);
        if (existing) {
          existing.questionCount += 1;
        } else {
          counts.set(tag.slug, {
            slug: tag.slug,
            label: tag.label,
            questionCount: 1
          });
        }
      }
    }
    return Array.from(counts.values()).sort(
      (a, b) => b.questionCount - a.questionCount || a.slug.localeCompare(b.slug)
    );
  };

  return {
    listTagsByUser: async () => computeTagCounts(),
    listByUser: async (
      _userId: string,
      filters: InterviewQuestionListFilters
    ): Promise<InterviewQuestionListData> => {
      const all = Array.from(store.values());
      const filtered = all.filter((item) => {
        if (filters.query) {
          const q = filters.query.toLowerCase();
          const haystack = [
            item.title,
            item.promptDetails ?? '',
            item.solutionMarkdown ?? '',
            ...item.tags.map((tag) => tag.label)
          ]
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(q)) {
            return false;
          }
        }
        if (filters.tags && filters.tags.length > 0) {
          const itemSlugs = new Set(item.tags.map((tag) => tag.slug));
          if (filters.tagMode === 'all') {
            if (!filters.tags.every((slug) => itemSlugs.has(slug))) {
              return false;
            }
          } else if (!filters.tags.some((slug) => itemSlugs.has(slug))) {
            return false;
          }
        }
        if (filters.solution === 'HAS_SOLUTION' && !item.solutionMarkdown) {
          return false;
        }
        if (filters.solution === 'NEEDS_SOLUTION' && item.solutionMarkdown) {
          return false;
        }
        if (filters.difficulty && item.difficulty !== filters.difficulty) {
          return false;
        }
        return true;
      });

      return {
        items: filtered,
        totalCount: all.length,
        solvedCount: all.filter((item) => Boolean(item.solutionMarkdown)).length,
        tags: computeTagCounts()
      };
    },
    findById: async (_userId: string, id: string) => store.get(id) ?? null,
    create: async (_userId: string, params: CreateInterviewQuestionParams) => {
      sequence += 1;
      const now = new Date(Date.now() + sequence * 1000).toISOString();
      const created: InterviewQuestionDto = {
        id: `q-${sequence}`,
        title: params.title,
        promptDetails: params.promptDetails,
        difficulty: params.difficulty,
        tags: params.tags,
        solutionMarkdown: null,
        solutionProvider: null,
        solutionModel: null,
        solutionGeneratedAt: null,
        createdAt: now,
        updatedAt: now
      };
      store.set(created.id, created);
      return created;
    },
    update: async (_userId: string, id: string, params: UpdateInterviewQuestionParams) => {
      const existing = store.get(id);
      if (!existing) {
        return null;
      }
      const now = new Date().toISOString();
      const nextSolution =
        params.solutionMarkdown !== undefined
          ? params.solutionMarkdown
          : existing.solutionMarkdown;
      const updated: InterviewQuestionDto = {
        ...existing,
        title: params.title !== undefined ? params.title : existing.title,
        promptDetails:
          params.promptDetails !== undefined ? params.promptDetails : existing.promptDetails,
        difficulty: params.difficulty !== undefined ? params.difficulty : existing.difficulty,
        tags: params.tags !== undefined ? params.tags : existing.tags,
        solutionMarkdown: nextSolution,
        solutionProvider:
          params.solutionMarkdown !== undefined
            ? params.solutionMarkdown
              ? 'manual'
              : null
            : existing.solutionProvider,
        solutionModel:
          params.solutionMarkdown !== undefined
            ? params.solutionMarkdown
              ? 'manual'
              : null
            : existing.solutionModel,
        solutionGeneratedAt:
          params.solutionMarkdown !== undefined
            ? params.solutionMarkdown
              ? now
              : null
            : existing.solutionGeneratedAt,
        updatedAt: now
      };
      store.set(id, updated);
      return updated;
    },
    saveSolution: async (_userId: string, id: string, params: SaveInterviewSolutionParams) => {
      const existing = store.get(id);
      if (!existing) {
        return null;
      }
      const now = new Date().toISOString();
      const saved: InterviewQuestionDto = {
        ...existing,
        solutionMarkdown: params.solutionMarkdown,
        solutionProvider: params.provider,
        solutionModel: params.model,
        solutionGeneratedAt: now,
        updatedAt: now
      };
      store.set(id, saved);
      return saved;
    },
    delete: async (_userId: string, id: string) => store.delete(id)
  };
}

test('Interview Bank HTTP API manages questions, tag filters, persisted AI answers, and force regeneration', async () => {
  const repo = createInMemoryInterviewRepo();
  let generationCount = 0;
  const capturedInstructions: Array<string | null> = [];

  const mockAi: InterviewAiPort = {
    getStatus: async (): Promise<InterviewAiStatusDto> => ({
      available: true,
      provider: 'openrouter',
      model: 'z-ai/glm-5.3:free',
      availableModels: ['z-ai/glm-5.3:free', 'qwen/qwen3-coder'],
      message: 'OpenRouter ready (z-ai/glm-5.3:free).'
    }),
    generateSolution: async (request, callbacks) => {
      assert.equal(callbacks?.signal?.aborted ?? false, false);
      generationCount += 1;
      capturedInstructions.push(request.customInstruction);
      const chunks = [
        `## Answer v${generationCount}\n\n`,
        `Solution for **${request.title}**`
      ];
      for (const chunk of chunks) {
        await new Promise((resolve) => setTimeout(resolve, 10));
        assert.equal(callbacks?.signal?.aborted ?? false, false);
        await callbacks?.onDelta?.(chunk);
      }
      return {
        markdown: chunks.join(''),
        provider: 'openrouter',
        model: request.model ?? 'z-ai/glm-5.3:free'
      };
    }
  };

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
    sessionSecret: 'interview-bank-test-secret-0123456'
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
    interviewQuestions: repo,
    interviewAi: mockAi
  });

  const cookie = `jobboard_sid=${encodeURIComponent(signer.sign(session.id))}`;
  await new Promise<void>((resolve) => server.listen(0, resolve));

  try {
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const baseUrl = `http://127.0.0.1:${address.port}`;

    const unauthRes = await fetch(`${baseUrl}/api/interview-questions`);
    assert.equal(unauthRes.status, 401);

    const statusRes = await fetch(`${baseUrl}/api/interview-questions/ai-status`, {
      headers: { Cookie: cookie }
    });
    assert.equal(statusRes.status, 200);
    const aiStatus = (await statusRes.json()) as InterviewAiStatusDto;
    assert.equal(aiStatus.available, true);
    assert.equal(aiStatus.model, 'z-ai/glm-5.3:free');

    const createJsRes = await fetch(`${baseUrl}/api/interview-questions`, {
      method: 'POST',
      headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Explain JavaScript closures and lexical scope',
        difficulty: 'MEDIUM',
        tags: ['JS', 'dsa', 'js']
      })
    });
    assert.equal(createJsRes.status, 201);
    const jsQuestion = (await createJsRes.json()) as InterviewQuestionDto;
    assert.deepEqual(
      jsQuestion.tags.map((t) => t.slug),
      ['js', 'dsa']
    );

    const createSqlRes = await fetch(`${baseUrl}/api/interview-questions`, {
      method: 'POST',
      headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Difference between RANK and DENSE_RANK in SQL',
        difficulty: 'EASY',
        tags: ['sql']
      })
    });
    assert.equal(createSqlRes.status, 201);

    const filterSqlRes = await fetch(`${baseUrl}/api/interview-questions?tags=sql`, {
      headers: { Cookie: cookie }
    });
    assert.equal(filterSqlRes.status, 200);
    const sqlList = (await filterSqlRes.json()) as InterviewQuestionListResponseDto;
    assert.equal(sqlList.items.length, 1);
    assert.equal(sqlList.items[0]?.tags[0]?.slug, 'sql');

    const filterAllRes = await fetch(
      `${baseUrl}/api/interview-questions?tags=js,sql&tagMode=all`,
      { headers: { Cookie: cookie } }
    );
    const allMatchList = (await filterAllRes.json()) as InterviewQuestionListResponseDto;
    assert.equal(allMatchList.items.length, 0);

    const filterAnyRes = await fetch(
      `${baseUrl}/api/interview-questions?tags=js,sql&tagMode=any`,
      { headers: { Cookie: cookie } }
    );
    const anyMatchList = (await filterAnyRes.json()) as InterviewQuestionListResponseDto;
    assert.equal(anyMatchList.items.length, 2);

    const firstStreamRes = await fetch(
      `${baseUrl}/api/interview-questions/${jsQuestion.id}/solution`,
      {
        method: 'POST',
        headers: {
          Cookie: cookie,
          'Content-Type': 'application/json',
          Accept: 'text/event-stream'
        },
        body: JSON.stringify({ force: false })
      }
    );
    assert.equal(firstStreamRes.status, 200);
    assert.ok(firstStreamRes.headers.get('content-type')?.includes('text/event-stream'));
    const sseText = await firstStreamRes.text();
    assert.ok(sseText.includes('event: start'));
    assert.ok(sseText.includes('event: chunk'));
    assert.ok(sseText.includes('event: done'));
    assert.ok(sseText.includes('Answer v1'));
    assert.equal(generationCount, 1);

    const cachedRes = await fetch(
      `${baseUrl}/api/interview-questions/${jsQuestion.id}/solution`,
      {
        method: 'POST',
        headers: {
          Cookie: cookie,
          'Content-Type': 'application/json',
          Accept: 'text/event-stream'
        },
        body: JSON.stringify({ force: false })
      }
    );
    assert.equal(cachedRes.status, 200);
    assert.ok(cachedRes.headers.get('content-type')?.includes('application/json'));
    const cachedPayload = (await cachedRes.json()) as {
      cached: boolean;
      question: InterviewQuestionDto;
    };
    assert.equal(cachedPayload.cached, true);
    assert.ok(cachedPayload.question.solutionMarkdown?.includes('Answer v1'));
    assert.equal(generationCount, 1);

    const forceRes = await fetch(
      `${baseUrl}/api/interview-questions/${jsQuestion.id}/solution`,
      {
        method: 'POST',
        headers: {
          Cookie: cookie,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          force: true,
          customInstruction: 'Include V8 garbage collection detail'
        })
      }
    );
    assert.equal(forceRes.status, 200);
    const forcePayload = (await forceRes.json()) as {
      cached: boolean;
      question: InterviewQuestionDto;
    };
    assert.equal(forcePayload.cached, false);
    assert.equal(generationCount, 2);
    assert.equal(capturedInstructions[1], 'Include V8 garbage collection detail');
    assert.ok(forcePayload.question.solutionMarkdown?.includes('Answer v2'));

    const deleteRes = await fetch(`${baseUrl}/api/interview-questions/${jsQuestion.id}`, {
      method: 'DELETE',
      headers: { Cookie: cookie }
    });
    assert.equal(deleteRes.status, 200);

    const remainingTagsRes = await fetch(`${baseUrl}/api/interview-questions/tags`, {
      headers: { Cookie: cookie }
    });
    const remainingTags = (await remainingTagsRes.json()) as InterviewTagOptionDto[];
    assert.deepEqual(
      remainingTags.map((tag) => tag.slug),
      ['sql']
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
