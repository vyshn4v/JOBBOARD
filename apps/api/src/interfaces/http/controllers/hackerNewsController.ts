import type {
  GetHackerNewsEmailPreviewUseCase,
  GetHackerNewsFeedUseCase,
  MarkHackerNewsReadUseCase,
  MarkHackerNewsUnreadUseCase,
  SendHackerNewsDigestUseCase,
  SyncHackerNewsUseCase
} from '../../../application/useCases/hackerNews/HackerNewsUseCases.js';
import { requireAuthContext, sendJson } from '../context.js';
import { readJsonBody } from '../requestBody.js';
import type { RouteHandler } from '../router.js';

export interface HackerNewsControllerDependencies {
  getFeed: GetHackerNewsFeedUseCase;
  syncFeed: SyncHackerNewsUseCase;
  previewEmail: GetHackerNewsEmailPreviewUseCase;
  sendDigest: SendHackerNewsDigestUseCase;
  markRead: MarkHackerNewsReadUseCase;
  markUnread: MarkHackerNewsUnreadUseCase;
}

export interface HackerNewsController {
  getFeed: RouteHandler;
  sync: RouteHandler;
  emailPreview: RouteHandler;
  sendDigest: RouteHandler;
  markRead: RouteHandler;
  markUnread: RouteHandler;
}

interface SendDigestRequestBody {
  force?: boolean | undefined;
}

interface MarkReadRequestBody {
  hnIds?: string[] | undefined;
  markAll?: boolean | undefined;
}

export function createHackerNewsController(
  deps: HackerNewsControllerDependencies
): HackerNewsController {
  return {
    async getFeed(ctx) {
      requireAuthContext(ctx);
      const feed = await deps.getFeed.execute({
        query: ctx.url.searchParams.get('q') ?? undefined,
        digest: ctx.url.searchParams.get('digest') ?? undefined,
        sort: ctx.url.searchParams.get('sort') ?? undefined,
        page: ctx.url.searchParams.get('page') ?? undefined,
        limit: ctx.url.searchParams.get('limit') ?? undefined
      });
      sendJson(ctx.res, 200, feed);
    },

    async sync(ctx) {
      requireAuthContext(ctx);
      const result = await deps.syncFeed.execute();
      sendJson(ctx.res, 200, result);
    },

    async emailPreview(ctx) {
      requireAuthContext(ctx);
      const scope = ctx.url.searchParams.get('scope') ?? undefined;
      const preview = await deps.previewEmail.execute(scope);
      sendJson(ctx.res, 200, preview);
    },

    async sendDigest(ctx) {
      requireAuthContext(ctx);
      const contentLength = Number.parseInt(ctx.req.headers['content-length'] ?? '0', 10);
      const body: SendDigestRequestBody =
        Number.isFinite(contentLength) && contentLength > 0
          ? await readJsonBody<SendDigestRequestBody>(ctx.req)
          : {};
      const result = await deps.sendDigest.execute({
        syncFirst: true,
        force: body.force === true
      });
      sendJson(ctx.res, 200, result);
    },

    async markRead(ctx) {
      requireAuthContext(ctx);
      const body = await readJsonBody<MarkReadRequestBody>(ctx.req);
      const result = await deps.markRead.execute({
        hnIds: body.hnIds,
        markAll: body.markAll
      });
      sendJson(ctx.res, 200, result);
    },

    async markUnread(ctx) {
      requireAuthContext(ctx);
      const result = await deps.markUnread.execute(ctx.params.hnId ?? '');
      sendJson(ctx.res, 200, result);
    }
  };
}
