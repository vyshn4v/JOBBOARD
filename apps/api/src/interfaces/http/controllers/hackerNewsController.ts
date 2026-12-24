import type {
  GetHackerNewsEmailPreviewUseCase,
  GetHackerNewsFeedUseCase,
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
}

export interface HackerNewsController {
  getFeed: RouteHandler;
  sync: RouteHandler;
  emailPreview: RouteHandler;
  sendDigest: RouteHandler;
}

interface SendDigestRequestBody {
  force?: boolean | undefined;
}

export function createHackerNewsController(
  deps: HackerNewsControllerDependencies
): HackerNewsController {
  return {
    async getFeed(ctx) {
      requireAuthContext(ctx);
      const feed = await deps.getFeed.execute();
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
    }
  };
}
