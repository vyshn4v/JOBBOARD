import assert from 'node:assert/strict';
import test from 'node:test';
import type { UsefulLinkDto, UsefulLinkListResponseDto } from '@jobboard/shared';
import type { AuthSession } from '../src/domain/entities/AuthSession.js';
import type { User } from '../src/domain/entities/User.js';
import { DomainError } from '../src/domain/errors/DomainError.js';
import type { AuthSessionRepository } from '../src/domain/repositories/AuthSessionRepository.js';
import type {
  CreateUsefulLinkParams,
  UpdateUsefulLinkParams,
  UsefulLinkListData,
  UsefulLinkListFilters,
  UsefulLinkRepository
} from '../src/domain/repositories/UsefulLinkRepository.js';
import type { UserRepository } from '../src/domain/repositories/UserRepository.js';
import type { AppEnv } from '../src/infrastructure/config/env.js';
import { AesGcmCipher } from '../src/infrastructure/security/AesGcmCipher.js';
import { CookieSigner } from '../src/infrastructure/security/CookieSigner.js';
import { createAppServer } from '../src/interfaces/http/server.js';

function createInMemoryUsefulLinkRepo(): UsefulLinkRepository {
  const store = new Map<string, UsefulLinkDto>();
  let sequence = 0;

  const listChildren = (parentId: string): UsefulLinkDto[] =>
    Array.from(store.values())
      .filter((item) => item.parentId === parentId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((child) => ({ ...child, subLinks: [] }));

  return {
    async listByUser(
      _userId: string,
      filters: UsefulLinkListFilters
    ): Promise<UsefulLinkListData> {
      const q = filters.query?.toLowerCase() ?? '';
      const parents = Array.from(store.values()).filter((item) => item.parentId === null);
      const filtered = parents.filter((parent) => {
        if (filters.readStatus === 'UNREAD' && parent.isRead) {
          return false;
        }
        if (filters.readStatus === 'READ' && !parent.isRead) {
          return false;
        }
        if (!q) {
          return true;
        }
        const parentMatches =
          parent.title.toLowerCase().includes(q) || parent.url.toLowerCase().includes(q);
        if (parentMatches) {
          return true;
        }
        return listChildren(parent.id).some(
          (child) =>
            child.title.toLowerCase().includes(q) || child.url.toLowerCase().includes(q)
        );
      });

      filtered.sort((a, b) => {
        if (filters.sort === 'oldest') {
          return a.createdAt.localeCompare(b.createdAt);
        }
        if (filters.sort === 'title') {
          return a.title.toLowerCase().localeCompare(b.title.toLowerCase());
        }
        return b.createdAt.localeCompare(a.createdAt);
      });

      const total = filtered.length;
      const totalPages = Math.max(1, Math.ceil(total / filters.limit));
      const page = Math.min(Math.max(1, filters.page), totalPages);
      const start = (page - 1) * filters.limit;

      return {
        items: filtered.slice(start, start + filters.limit).map((parent) => ({
          ...parent,
          subLinks: listChildren(parent.id)
        })),
        total,
        page,
        limit: filters.limit,
        totalPages
      };
    },
    async create(_userId: string, params: CreateUsefulLinkParams): Promise<UsefulLinkDto> {
      if (params.parentId !== null) {
        const parent = store.get(params.parentId);
        if (!parent) {
          throw new DomainError('NOT_FOUND', 'Parent useful link not found.');
        }
        if (parent.parentId !== null) {
          throw new DomainError('VALIDATION', 'Sub-links cannot have their own sub-links.');
        }
      }
      sequence += 1;
      const timestamp = new Date(Date.UTC(2026, 11, 22, 0, 0, sequence)).toISOString();
      const item: UsefulLinkDto = {
        id: `link-${sequence}`,
        parentId: params.parentId,
        title: params.title,
        url: params.url,
        readAt: null,
        isRead: false,
        createdAt: timestamp,
        updatedAt: timestamp,
        subLinks: []
      };
      store.set(item.id, item);
      return item;
    },
    async update(
      _userId: string,
      linkId: string,
      params: UpdateUsefulLinkParams
    ): Promise<UsefulLinkDto | null> {
      const existing = store.get(linkId);
      if (!existing) {
        return null;
      }
      const nextReadAt =
        params.isRead === undefined
          ? existing.readAt
          : params.isRead
            ? existing.readAt ?? new Date().toISOString()
            : null;
      const updated: UsefulLinkDto = {
        ...existing,
        title: params.title ?? existing.title,
        url: params.url ?? existing.url,
        readAt: nextReadAt,
        isRead: nextReadAt !== null,
        updatedAt: new Date().toISOString(),
        subLinks: existing.parentId === null ? listChildren(existing.id) : []
      };
      store.set(linkId, updated);
      return updated;
    },
    async delete(_userId: string, linkId: string): Promise<boolean> {
      if (!store.has(linkId)) {
        return false;
      }
      for (const item of Array.from(store.values())) {
        if (item.parentId === linkId) {
          store.delete(item.id);
        }
      }
      return store.delete(linkId);
    }
  };
}

test('Useful Links HTTP API enforces auth, validates URLs, enforces single-level sub-links, paginates, searches, updates, and deletes', async () => {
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
    sessionSecret: secret
  };

  const server = createAppServer({
    env,
    pool: null,
    users: usersRepo,
    authSessions: sessionsRepo,
    usefulLinks: createInMemoryUsefulLinkRepo(),
    enableScheduler: false,
    staticDir: null
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  const headers = {
    Cookie: `jobboard_sid=${encodeURIComponent(signer.sign(sessionId))}`,
    'Content-Type': 'application/json'
  };

  try {
    const unauth = await fetch(`${baseUrl}/api/useful-links`);
    assert.equal(unauth.status, 401);

    const badUrl = await fetch(`${baseUrl}/api/useful-links`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ title: 'Bad', url: 'javascript:alert(1)' })
    });
    assert.equal(badUrl.status, 400);

    const badTitle = await fetch(`${baseUrl}/api/useful-links`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ title: '   ', url: 'https://example.com' })
    });
    assert.equal(badTitle.status, 400);

    const createdIds: string[] = [];
    for (const [title, url] of [
      ['MDN Web Docs', 'https://developer.mozilla.org/'],
      ['PostgreSQL Docs', 'https://www.postgresql.org/docs/'],
      ['Node.js Docs', 'https://nodejs.org/api/']
    ]) {
      const createdRes = await fetch(`${baseUrl}/api/useful-links`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ title, url })
      });
      assert.equal(createdRes.status, 201);
      const created = (await createdRes.json()) as UsefulLinkDto;
      createdIds.push(created.id);
    }

    const pgParentId = createdIds[1];
    assert.ok(pgParentId);

    const subLinkRes = await fetch(`${baseUrl}/api/useful-links`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        title: 'Indexes Reference',
        url: 'https://www.postgresql.org/docs/current/indexes.html',
        parentId: pgParentId
      })
    });
    assert.equal(subLinkRes.status, 201);
    const subLink = (await subLinkRes.json()) as UsefulLinkDto;
    assert.equal(subLink.parentId, pgParentId);

    const nestedSubLinkRes = await fetch(`${baseUrl}/api/useful-links`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        title: 'Too Deep',
        url: 'https://www.postgresql.org/docs/current/indexes-types.html',
        parentId: subLink.id
      })
    });
    assert.equal(nestedSubLinkRes.status, 400);

    const page1Res = await fetch(`${baseUrl}/api/useful-links?page=1&limit=2&sort=recent`, {
      headers
    });
    assert.equal(page1Res.status, 200);
    const page1 = (await page1Res.json()) as UsefulLinkListResponseDto;
    assert.equal(page1.total, 3);
    assert.equal(page1.totalPages, 2);
    assert.equal(page1.items.length, 2);
    assert.equal(page1.items[0]?.title, 'Node.js Docs');
    assert.equal(page1.items[1]?.subLinks[0]?.title, 'Indexes Reference');

    const clampedRes = await fetch(`${baseUrl}/api/useful-links?page=9&limit=2&sort=oldest`, {
      headers
    });
    assert.equal(clampedRes.status, 200);
    const clamped = (await clampedRes.json()) as UsefulLinkListResponseDto;
    assert.equal(clamped.page, 2);
    assert.equal(clamped.items[0]?.title, 'Node.js Docs');

    const subSearchRes = await fetch(`${baseUrl}/api/useful-links?q=Indexes`, { headers });
    const subSearched = (await subSearchRes.json()) as UsefulLinkListResponseDto;
    assert.equal(subSearched.total, 1);
    assert.equal(subSearched.items[0]?.title, 'PostgreSQL Docs');
    assert.equal(subSearched.items[0]?.subLinks[0]?.title, 'Indexes Reference');

    const patchRes = await fetch(`${baseUrl}/api/useful-links/${pgParentId}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ title: 'PostgreSQL 19 Docs' })
    });
    assert.equal(patchRes.status, 200);
    const patched = (await patchRes.json()) as UsefulLinkDto;
    assert.equal(patched.title, 'PostgreSQL 19 Docs');
    assert.equal(patched.subLinks.length, 1);
    assert.equal(patched.isRead, false);
    assert.equal(patched.readAt, null);

    const badReadRes = await fetch(`${baseUrl}/api/useful-links/${pgParentId}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ isRead: 'yes' })
    });
    assert.equal(badReadRes.status, 400);

    const emptyPatchRes = await fetch(`${baseUrl}/api/useful-links/${pgParentId}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({})
    });
    assert.equal(emptyPatchRes.status, 400);

    const markReadRes = await fetch(`${baseUrl}/api/useful-links/${pgParentId}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ isRead: true })
    });
    assert.equal(markReadRes.status, 200);
    const markedRead = (await markReadRes.json()) as UsefulLinkDto;
    assert.equal(markedRead.isRead, true);
    assert.ok(markedRead.readAt);

    const markReadAgainRes = await fetch(`${baseUrl}/api/useful-links/${pgParentId}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ isRead: true })
    });
    assert.equal(markReadAgainRes.status, 200);
    const markedReadAgain = (await markReadAgainRes.json()) as UsefulLinkDto;
    assert.equal(markedReadAgain.readAt, markedRead.readAt);

    const readOnlyRes = await fetch(`${baseUrl}/api/useful-links?readStatus=READ`, { headers });
    const readOnly = (await readOnlyRes.json()) as UsefulLinkListResponseDto;
    assert.equal(readOnly.total, 1);
    assert.equal(readOnly.items[0]?.id, pgParentId);

    const unreadOnlyRes = await fetch(`${baseUrl}/api/useful-links?readStatus=UNREAD`, { headers });
    const unreadOnly = (await unreadOnlyRes.json()) as UsefulLinkListResponseDto;
    assert.equal(unreadOnly.total, 2);

    const subMarkReadRes = await fetch(`${baseUrl}/api/useful-links/${subLink.id}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ isRead: true })
    });
    assert.equal(subMarkReadRes.status, 200);
    const subMarkedRead = (await subMarkReadRes.json()) as UsefulLinkDto;
    assert.equal(subMarkedRead.isRead, true);

    const markUnreadRes = await fetch(`${baseUrl}/api/useful-links/${pgParentId}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ isRead: false })
    });
    assert.equal(markUnreadRes.status, 200);
    const markedUnread = (await markUnreadRes.json()) as UsefulLinkDto;
    assert.equal(markedUnread.isRead, false);
    assert.equal(markedUnread.readAt, null);
    assert.equal(markedUnread.subLinks[0]?.isRead, true);

    const missingPatch = await fetch(`${baseUrl}/api/useful-links/missing`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ title: 'Nope' })
    });
    assert.equal(missingPatch.status, 404);

    const delRes = await fetch(`${baseUrl}/api/useful-links/${pgParentId}`, {
      method: 'DELETE',
      headers
    });
    assert.equal(delRes.status, 200);

    const afterDelRes = await fetch(`${baseUrl}/api/useful-links?q=Indexes`, { headers });
    const afterDel = (await afterDelRes.json()) as UsefulLinkListResponseDto;
    assert.equal(afterDel.total, 0);

    const missingDel = await fetch(`${baseUrl}/api/useful-links/${subLink.id}`, {
      method: 'DELETE',
      headers
    });
    assert.equal(missingDel.status, 404);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
});
