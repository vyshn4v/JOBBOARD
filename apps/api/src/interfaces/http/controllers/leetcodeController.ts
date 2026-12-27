import type {
  ImportSolvedLeetCodeQuestionsInput,
  SaveLeetCodeQuestionInput,
  SyncLeetCodeCatalogInput,
  UpdateLeetCodeQuestionInput
} from '@jobboard/shared';
import type {
  DeleteLeetCodeQuestionUseCase,
  GetLeetCodeDashboardUseCase,
  ImportSolvedLeetCodeQuestionsUseCase,
  ListLeetCodeBoardUseCase,
  ListLeetCodeTagsUseCase,
  SaveLeetCodeQuestionUseCase,
  SearchLeetCodeCatalogUseCase,
  SyncLeetCodeCatalogUseCase,
  UpdateLeetCodeQuestionUseCase
} from '../../../application/useCases/leetcode/LeetCodeUseCases.js';
import { requireAuthContext, requireRouteParam, sendJson } from '../context.js';
import { readJsonBody } from '../requestBody.js';
import type { RouteHandler } from '../router.js';

export interface LeetCodeControllerDependencies {
  getDashboard: GetLeetCodeDashboardUseCase;
  listTags: ListLeetCodeTagsUseCase;
  searchCatalog: SearchLeetCodeCatalogUseCase;
  syncCatalog: SyncLeetCodeCatalogUseCase;
  listBoard: ListLeetCodeBoardUseCase;
  saveQuestion: SaveLeetCodeQuestionUseCase;
  updateQuestion: UpdateLeetCodeQuestionUseCase;
  deleteQuestion: DeleteLeetCodeQuestionUseCase;
  importSolved: ImportSolvedLeetCodeQuestionsUseCase;
}

export interface LeetCodeController {
  getDashboard: RouteHandler;
  listTags: RouteHandler;
  searchCatalog: RouteHandler;
  syncCatalog: RouteHandler;
  listBoard: RouteHandler;
  saveQuestion: RouteHandler;
  updateQuestion: RouteHandler;
  deleteQuestion: RouteHandler;
  importSolved: RouteHandler;
}

const MAX_IMPORT_BODY_BYTES = 256 * 1024;

export function createLeetCodeController(
  deps: LeetCodeControllerDependencies
): LeetCodeController {
  return {
    async getDashboard(ctx) {
      const auth = requireAuthContext(ctx);
      const dashboard = await deps.getDashboard.execute(auth.userId);
      sendJson(ctx.res, 200, dashboard);
    },

    async listTags(ctx) {
      requireAuthContext(ctx);
      const tags = await deps.listTags.execute();
      sendJson(ctx.res, 200, tags);
    },

    async searchCatalog(ctx) {
      const auth = requireAuthContext(ctx);
      const results = await deps.searchCatalog.execute(auth.userId, {
        query: ctx.url.searchParams.get('q') ?? undefined,
        difficulty: ctx.url.searchParams.get('difficulty') ?? undefined,
        track: ctx.url.searchParams.get('track') ?? undefined,
        tag: ctx.url.searchParams.get('tag') ?? undefined,
        page: ctx.url.searchParams.get('page') ?? undefined,
        limit: ctx.url.searchParams.get('limit') ?? undefined
      });
      sendJson(ctx.res, 200, results);
    },

    async syncCatalog(ctx) {
      requireAuthContext(ctx);
      const contentLength = Number.parseInt(ctx.req.headers['content-length'] ?? '0', 10);
      let force = false;
      if (Number.isFinite(contentLength) && contentLength > 0) {
        const body = await readJsonBody<SyncLeetCodeCatalogInput>(ctx.req);
        force = body.force === true;
      } else {
        force = ctx.url.searchParams.get('force') === 'true';
      }
      const result = await deps.syncCatalog.execute(force);
      sendJson(ctx.res, 200, result);
    },

    async listBoard(ctx) {
      const auth = requireAuthContext(ctx);
      const items = await deps.listBoard.execute(auth.userId, {
        query: ctx.url.searchParams.get('q') ?? undefined,
        difficulty: ctx.url.searchParams.get('difficulty') ?? undefined,
        track: ctx.url.searchParams.get('track') ?? undefined,
        status: ctx.url.searchParams.get('status') ?? undefined,
        sort: ctx.url.searchParams.get('sort') ?? undefined,
        page: ctx.url.searchParams.get('page') ?? undefined,
        limit: ctx.url.searchParams.get('limit') ?? undefined
      });
      sendJson(ctx.res, 200, items);
    },

    async saveQuestion(ctx) {
      const auth = requireAuthContext(ctx);
      const body = await readJsonBody<SaveLeetCodeQuestionInput>(ctx.req);
      const saved = await deps.saveQuestion.execute(auth.userId, body);
      sendJson(ctx.res, 201, saved);
    },

    async updateQuestion(ctx) {
      const auth = requireAuthContext(ctx);
      const questionId = requireRouteParam(ctx, 'id');
      const body = await readJsonBody<UpdateLeetCodeQuestionInput>(ctx.req);
      const updated = await deps.updateQuestion.execute(auth.userId, questionId, body);
      sendJson(ctx.res, 200, updated);
    },

    async deleteQuestion(ctx) {
      const auth = requireAuthContext(ctx);
      const questionId = requireRouteParam(ctx, 'id');
      await deps.deleteQuestion.execute(auth.userId, questionId);
      sendJson(ctx.res, 200, { ok: true });
    },

    async importSolved(ctx) {
      const auth = requireAuthContext(ctx);
      const body = await readJsonBody<ImportSolvedLeetCodeQuestionsInput>(
        ctx.req,
        MAX_IMPORT_BODY_BYTES
      );
      const result = await deps.importSolved.execute(auth.userId, body);
      sendJson(ctx.res, 200, result);
    }
  };
}
