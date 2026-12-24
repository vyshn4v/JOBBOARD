import type {
  CreateInterviewQuestionInput,
  GenerateInterviewSolutionInput,
  UpdateInterviewQuestionInput
} from '@jobboard/shared';
import type {
  CreateInterviewQuestionUseCase,
  DeleteInterviewQuestionUseCase,
  GenerateInterviewSolutionUseCase,
  GetInterviewAiStatusUseCase,
  GetInterviewQuestionUseCase,
  ListInterviewQuestionsUseCase,
  ListInterviewTagsUseCase,
  UpdateInterviewQuestionUseCase
} from '../../../application/useCases/interviewBank/InterviewBankUseCases.js';
import { requireAuthContext, requireRouteParam, sendJson } from '../context.js';
import { mapErrorToHttp } from '../errorMapper.js';
import { readJsonBody } from '../requestBody.js';
import type { RouteHandler } from '../router.js';

export interface InterviewBankControllerDependencies {
  listQuestions: ListInterviewQuestionsUseCase;
  listTags: ListInterviewTagsUseCase;
  getQuestion: GetInterviewQuestionUseCase;
  createQuestion: CreateInterviewQuestionUseCase;
  updateQuestion: UpdateInterviewQuestionUseCase;
  deleteQuestion: DeleteInterviewQuestionUseCase;
  getAiStatus: GetInterviewAiStatusUseCase;
  generateSolution: GenerateInterviewSolutionUseCase;
}

export interface InterviewBankController {
  list: RouteHandler;
  listTags: RouteHandler;
  aiStatus: RouteHandler;
  getById: RouteHandler;
  create: RouteHandler;
  update: RouteHandler;
  remove: RouteHandler;
  generateSolution: RouteHandler;
}

function writeSseEvent(
  res: { write(chunk: string): boolean },
  eventName: string,
  payload: unknown
): void {
  res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
}

export function createInterviewBankController(
  deps: InterviewBankControllerDependencies
): InterviewBankController {
  return {
    async list(ctx) {
      const auth = requireAuthContext(ctx);
      const result = await deps.listQuestions.execute(auth.userId, {
        query: ctx.url.searchParams.get('q') ?? undefined,
        tags: ctx.url.searchParams.get('tags') ?? ctx.url.searchParams.get('tag') ?? undefined,
        tagMode: ctx.url.searchParams.get('tagMode') ?? undefined,
        solution: ctx.url.searchParams.get('solution') ?? undefined,
        difficulty: ctx.url.searchParams.get('difficulty') ?? undefined,
        sort: ctx.url.searchParams.get('sort') ?? undefined
      });
      sendJson(ctx.res, 200, result);
    },

    async listTags(ctx) {
      const auth = requireAuthContext(ctx);
      const tags = await deps.listTags.execute(auth.userId);
      sendJson(ctx.res, 200, tags);
    },

    async aiStatus(ctx) {
      requireAuthContext(ctx);
      const abortController = new AbortController();
      const onResponseClose = () => {
        if (!ctx.res.writableEnded) {
          abortController.abort();
        }
      };
      ctx.res.on('close', onResponseClose);
      try {
        const status = await deps.getAiStatus.execute(abortController.signal);
        sendJson(ctx.res, 200, status);
      } finally {
        ctx.res.off('close', onResponseClose);
      }
    },

    async getById(ctx) {
      const auth = requireAuthContext(ctx);
      const questionId = requireRouteParam(ctx, 'id');
      const question = await deps.getQuestion.execute(auth.userId, questionId);
      sendJson(ctx.res, 200, question);
    },

    async create(ctx) {
      const auth = requireAuthContext(ctx);
      const body = await readJsonBody<CreateInterviewQuestionInput>(ctx.req);
      const created = await deps.createQuestion.execute(auth.userId, body);
      sendJson(ctx.res, 201, created);
    },

    async update(ctx) {
      const auth = requireAuthContext(ctx);
      const questionId = requireRouteParam(ctx, 'id');
      const body = await readJsonBody<UpdateInterviewQuestionInput>(ctx.req);
      const updated = await deps.updateQuestion.execute(auth.userId, questionId, body);
      sendJson(ctx.res, 200, updated);
    },

    async remove(ctx) {
      const auth = requireAuthContext(ctx);
      const questionId = requireRouteParam(ctx, 'id');
      await deps.deleteQuestion.execute(auth.userId, questionId);
      sendJson(ctx.res, 200, { ok: true });
    },

    async generateSolution(ctx) {
      const auth = requireAuthContext(ctx);
      const questionId = requireRouteParam(ctx, 'id');
      const contentLength = Number.parseInt(ctx.req.headers['content-length'] ?? '0', 10);
      const body: GenerateInterviewSolutionInput =
        Number.isFinite(contentLength) && contentLength > 0
          ? await readJsonBody<GenerateInterviewSolutionInput>(ctx.req)
          : {};

      const wantsStream = (ctx.req.headers.accept ?? '').includes('text/event-stream');
      if (!wantsStream) {
        const result = await deps.generateSolution.execute(auth.userId, questionId, body);
        sendJson(ctx.res, 200, result);
        return;
      }

      const abortController = new AbortController();
      const onResponseClose = () => {
        if (!ctx.res.writableEnded) {
          abortController.abort();
        }
      };
      ctx.res.on('close', onResponseClose);

      let streamStarted = false;
      let keepAliveTimer: ReturnType<typeof setInterval> | undefined;

      try {
        const result = await deps.generateSolution.execute(auth.userId, questionId, body, {
          signal: abortController.signal,
          onGenerationStart: () => {
            streamStarted = true;
            ctx.res.writeHead(200, {
              'Content-Type': 'text/event-stream; charset=utf-8',
              'Cache-Control': 'no-cache, no-transform',
              Connection: 'keep-alive',
              'X-Accel-Buffering': 'no'
            });
            writeSseEvent(ctx.res, 'start', { status: 'generating' });
            keepAliveTimer = setInterval(() => {
              if (!ctx.res.writableEnded) {
                ctx.res.write(': keepalive\n\n');
              }
            }, 10_000);
          },
          onDelta: (delta) => {
            if (!ctx.res.writableEnded && streamStarted) {
              writeSseEvent(ctx.res, 'chunk', { delta });
            }
          }
        });

        if (keepAliveTimer) {
          clearInterval(keepAliveTimer);
        }

        if (!streamStarted) {
          sendJson(ctx.res, 200, result);
          return;
        }

        if (!ctx.res.writableEnded) {
          writeSseEvent(ctx.res, 'done', result);
          ctx.res.end();
        }
      } catch (error) {
        if (keepAliveTimer) {
          clearInterval(keepAliveTimer);
        }
        if (!streamStarted) {
          throw error;
        }
        if (!ctx.res.writableEnded) {
          const mapped = mapErrorToHttp(error);
          writeSseEvent(ctx.res, 'error', mapped.body);
          ctx.res.end();
        }
      } finally {
        ctx.res.off('close', onResponseClose);
      }
    }
  };
}
