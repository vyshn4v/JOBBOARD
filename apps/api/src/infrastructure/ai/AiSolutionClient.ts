import type { InterviewAiStatusDto } from '@jobboard/shared';
import type {
  InterviewSolutionGenerationRequest,
  InterviewSolutionGenerationResult
} from '../../domain/entities/InterviewQuestion.js';
import { DomainError } from '../../domain/errors/DomainError.js';
import type {
  InterviewAiPort,
  InterviewAiStreamCallbacks
} from '../../domain/services/InterviewAiPort.js';

export interface AiSolutionClientConfig {
  appOrigin?: string | undefined;
  openrouterApiKey?: string | undefined;
  openrouterBaseUrl?: string | undefined;
  openrouterModel?: string | undefined;
  openrouterModels?: string | undefined;
}

const DEFAULT_OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';
export const DEFAULT_OPENROUTER_MODEL = 'z-ai/glm-5.3:free';

const AI_GENERATION_TIMEOUT_MS = 180_000;
const STATUS_PROBE_TIMEOUT_MS = 2_000;
const OPENROUTER_MODELS_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const CODING_TEMPERATURE = 0.1;

const FREE_FALLBACK_MODELS = [
  'nvidia/nemotron-3-ultra-550b-a55b:free',
  'google/gemma-4-31b-it:free',
  'nvidia/nemotron-3.5-super-vl:free',
  'nvidia/nemotron-3.5-lightning:free',
  'openrouter/free'
] as const;

const DEFAULT_OPENROUTER_MODELS = [
  'z-ai/glm-5.3:free',
  'nvidia/nemotron-3-ultra-550b-a55b:free',
  'google/gemma-4-31b-it:free',
  'nvidia/nemotron-3.5-super-vl:free',
  'nvidia/nemotron-3.5-lightning:free',
  'openrouter/free',
  'openrouter/auto',
  'openrouter/auto-code',
  'qwen/qwen3-coder',
  'deepseek/deepseek-chat-v3.1',
  'google/gemini-2.5-flash-lite',
  'openai/gpt-4o-mini',
  'anthropic/claude-sonnet-4.6',
  'meta-llama/llama-3.3-70b-instruct'
] as const;

const RETRYABLE_FALLBACK_STATUSES = new Set([404, 429, 502, 503, 504]);

function isUnavailableModelError(rawText: string): boolean {
  const lower = rawText.toLowerCase();
  return (
    lower.includes('no endpoints') ||
    lower.includes('not a valid model') ||
    lower.includes('model not found')
  );
}

function formatOpenRouterErrorText(status: number, rawText: string): string {
  try {
    const parsed = JSON.parse(rawText) as {
      error?: {
        message?: unknown;
        metadata?: { raw?: unknown } | null;
      } | string;
      message?: unknown;
    };
    if (typeof parsed.error === 'string' && parsed.error.trim().length > 0) {
      return `OpenRouter (${status}): ${parsed.error.trim()}`;
    }
    if (typeof parsed.error === 'object' && parsed.error !== null) {
      const rawDetail =
        typeof parsed.error.metadata?.raw === 'string'
          ? parsed.error.metadata.raw.trim()
          : '';
      const baseMessage =
        typeof parsed.error.message === 'string' ? parsed.error.message.trim() : '';
      if (rawDetail.length > 0) {
        return `OpenRouter (${status}): ${rawDetail}`;
      }
      if (baseMessage.length > 0) {
        return `OpenRouter (${status}): ${baseMessage}`;
      }
    }
    if (typeof parsed.message === 'string' && parsed.message.trim().length > 0) {
      return `OpenRouter (${status}): ${parsed.message.trim()}`;
    }
  } catch {
    if (rawText.trim().length > 0) {
      return `OpenRouter failed (${status}): ${rawText.trim().slice(0, 180)}`;
    }
  }
  return `OpenRouter failed with status ${status}.`;
}

function createLinkedAbortController(
  timeoutMs: number,
  externalSignal?: AbortSignal
): { controller: AbortController; cleanup: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new Error('OpenRouter request timed out.'));
  }, timeoutMs);

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  return {
    controller,
    cleanup: () => {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    }
  };
}

function buildSystemPrompt(): string {
  return [
    'You are a senior software engineer helping a candidate prepare for technical interviews.',
    'Carefully trace every expression, loop iteration, intermediate value, and SQL predicate before stating any result so all printed outputs and explanations are 100% accurate.',
    'Do not assume or skip steps; verify the exact evaluation of each chained operation.',
    'Write a clear, accurate, well-structured Markdown answer formatted with:',
    '1. A concise direct summary suitable to say aloud in an interview.',
    '2. Key technical concepts, rules, or trade-offs as short bullet points.',
    '3. Step-by-step execution trace and concrete code or SQL examples in fenced code blocks when helpful.',
    '4. Time and space complexity or common pitfalls and edge cases where relevant.'
  ].join('\n');
}

function buildUserPrompt(request: InterviewSolutionGenerationRequest): string {
  const lines = [`Interview Question: ${request.title}`];
  if (request.tags.length > 0) {
    lines.push(`Topic Tags: ${request.tags.map((tag) => tag.label).join(', ')}`);
  }
  if (request.difficulty) {
    lines.push(`Difficulty: ${request.difficulty}`);
  }
  if (request.promptDetails) {
    lines.push(`Additional Context:\n${request.promptDetails}`);
  }
  if (request.customInstruction) {
    lines.push(`Special Focus / Regeneration Request:\n${request.customInstruction}`);
  }
  return lines.join('\n\n');
}

function parseCustomModelList(raw: string): string[] {
  return raw
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

function mergeOrderedUniqueModels(...lists: ReadonlyArray<readonly string[]>): string[] {
  const seen = new Set<string>();
  const merged: string[] = [];
  for (const list of lists) {
    for (const model of list) {
      const trimmed = model.trim();
      if (trimmed.length === 0 || seen.has(trimmed)) {
        continue;
      }
      seen.add(trimmed);
      merged.push(trimmed);
    }
  }
  return merged;
}

async function consumeLineStream(
  body: ReadableStream<Uint8Array>,
  onLine: (line: string) => Promise<void> | void
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        break;
      }
      buffer += decoder.decode(value, { stream: true });
      let newlineIndex = buffer.indexOf('\n');
      while (newlineIndex !== -1) {
        const line = buffer.slice(0, newlineIndex).trim();
        buffer = buffer.slice(newlineIndex + 1);
        if (line.length > 0) {
          await onLine(line);
        }
        newlineIndex = buffer.indexOf('\n');
      }
    }

    buffer += decoder.decode();
    const trailing = buffer.trim();
    if (trailing.length > 0) {
      await onLine(trailing);
    }
  } finally {
    reader.releaseLock();
  }
}

export class AiSolutionClient implements InterviewAiPort {
  private readonly appOrigin: string;
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly defaultModel: string;
  private readonly configuredModels: string[];
  private modelsCache: { models: string[]; expiresAt: number } | null = null;

  constructor(
    config: AiSolutionClientConfig = {},
    private readonly fetchFn: typeof fetch = globalThis.fetch
  ) {
    this.appOrigin = config.appOrigin?.trim() || 'http://localhost:4000';
    this.apiKey = config.openrouterApiKey?.trim() ?? '';
    this.baseUrl = (config.openrouterBaseUrl?.trim() || DEFAULT_OPENROUTER_BASE_URL).replace(
      /\/+$/,
      ''
    );
    this.defaultModel = config.openrouterModel?.trim() || DEFAULT_OPENROUTER_MODEL;
    this.configuredModels = parseCustomModelList(config.openrouterModels ?? '');
  }

  private async fetchOpenRouterModels(signal?: AbortSignal): Promise<string[]> {
    if (this.modelsCache && this.modelsCache.expiresAt > Date.now()) {
      return this.modelsCache.models;
    }

    const { controller, cleanup } = createLinkedAbortController(STATUS_PROBE_TIMEOUT_MS, signal);
    try {
      const response = await this.fetchFn(`${this.baseUrl}/models`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal
      });
      if (!response.ok) {
        return [];
      }
      const payload = (await response.json().catch(() => null)) as {
        data?: Array<{ id?: unknown }>;
      } | null;
      if (!payload || !Array.isArray(payload.data)) {
        return [];
      }
      const remoteIds = payload.data
        .map((entry) => (typeof entry?.id === 'string' ? entry.id.trim() : ''))
        .filter((id) => id.length > 0 && !id.startsWith('~'));
      if (remoteIds.length > 0) {
        this.modelsCache = {
          models: remoteIds,
          expiresAt: Date.now() + OPENROUTER_MODELS_CACHE_TTL_MS
        };
      }
      return remoteIds;
    } catch {
      return [];
    } finally {
      cleanup();
    }
  }

  async getStatus(signal?: AbortSignal): Promise<InterviewAiStatusDto> {
    if (!this.apiKey) {
      return {
        available: false,
        provider: 'unconfigured',
        model: this.defaultModel,
        availableModels: mergeOrderedUniqueModels(
          [this.defaultModel],
          this.configuredModels,
          DEFAULT_OPENROUTER_MODELS
        ),
        message: 'OPENROUTER_API_KEY is not configured in .env.'
      };
    }

    const remoteModels = await this.fetchOpenRouterModels(signal);
    const availableModels = mergeOrderedUniqueModels(
      [this.defaultModel],
      this.configuredModels,
      DEFAULT_OPENROUTER_MODELS,
      remoteModels
    );

    return {
      available: true,
      provider: 'openrouter',
      model: this.defaultModel,
      availableModels,
      message: `OpenRouter ready (${this.defaultModel}).`
    };
  }

  async generateSolution(
    request: InterviewSolutionGenerationRequest,
    callbacks: InterviewAiStreamCallbacks = {}
  ): Promise<InterviewSolutionGenerationResult> {
    if (!this.apiKey) {
      throw new DomainError(
        'EXTERNAL_SERVICE',
        'OPENROUTER_API_KEY is not configured in .env.'
      );
    }

    const requestedModel = request.model ?? this.defaultModel;
    const candidates =
      requestedModel.endsWith(':free') && requestedModel !== 'openrouter/free'
        ? mergeOrderedUniqueModels([requestedModel], FREE_FALLBACK_MODELS)
        : [requestedModel];

    const { controller, cleanup } = createLinkedAbortController(
      AI_GENERATION_TIMEOUT_MS,
      callbacks.signal
    );

    const messages = [
      { role: 'system', content: buildSystemPrompt() },
      { role: 'user', content: buildUserPrompt(request) }
    ];
    const requestHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${this.apiKey}`,
      'HTTP-Referer': this.appOrigin,
      'X-Title': 'JOBBOARD'
    };

    try {
      for (let index = 0; index < candidates.length; index += 1) {
        const candidateModel = candidates[index];
        if (!candidateModel) {
          continue;
        }
        const allowFallback = index < candidates.length - 1;
        const result = await this.attemptCandidate({
          candidateModel,
          messages,
          requestHeaders,
          signal: controller.signal,
          allowFallback,
          callbacks
        });
        if (result) {
          return result;
        }
      }
      throw new DomainError('EXTERNAL_SERVICE', 'OpenRouter returned an empty response.');
    } catch (error) {
      if (error instanceof DomainError) {
        throw error;
      }
      if (controller.signal.aborted) {
        const reason = controller.signal.reason;
        if (reason instanceof Error && reason.message.trim().length > 0) {
          throw new DomainError('EXTERNAL_SERVICE', reason.message);
        }
        throw new DomainError('EXTERNAL_SERVICE', 'OpenRouter request was cancelled.');
      }
      const detail =
        error instanceof Error && error.message.trim().length > 0
          ? ` (${error.message.trim()})`
          : '';
      throw new DomainError('EXTERNAL_SERVICE', `Unable to reach OpenRouter${detail}.`);
    } finally {
      cleanup();
    }
  }

  private async attemptCandidate(params: {
    candidateModel: string;
    messages: Array<{ role: string; content: string }>;
    requestHeaders: Record<string, string>;
    signal: AbortSignal;
    allowFallback: boolean;
    callbacks: InterviewAiStreamCallbacks;
  }): Promise<InterviewSolutionGenerationResult | null> {
    const buildBody = (includeTemperature: boolean) =>
      JSON.stringify({
        model: params.candidateModel,
        stream: true,
        ...(includeTemperature ? { temperature: CODING_TEMPERATURE } : {}),
        messages: params.messages
      });

    let response = await this.fetchFn(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: params.requestHeaders,
      body: buildBody(true),
      signal: params.signal
    });

    if (response.status === 400) {
      const errBody = await response.text().catch(() => '');
      if (params.allowFallback && isUnavailableModelError(errBody)) {
        return null;
      }
      if (errBody.toLowerCase().includes('temperature')) {
        response = await this.fetchFn(`${this.baseUrl}/chat/completions`, {
          method: 'POST',
          headers: params.requestHeaders,
          body: buildBody(false),
          signal: params.signal
        });
      } else {
        throw new DomainError(
          'EXTERNAL_SERVICE',
          formatOpenRouterErrorText(400, errBody)
        );
      }
    }

    if (!response.ok) {
      const rawText = await response.text().catch(() => '');
      if (
        params.allowFallback &&
        (RETRYABLE_FALLBACK_STATUSES.has(response.status) || isUnavailableModelError(rawText))
      ) {
        return null;
      }
      throw new DomainError(
        'EXTERNAL_SERVICE',
        formatOpenRouterErrorText(response.status, rawText)
      );
    }

    if (!response.body) {
      if (params.allowFallback) {
        return null;
      }
      throw new DomainError('EXTERNAL_SERVICE', 'OpenRouter returned an empty stream.');
    }

    let fullText = '';
    let resolvedModel = params.candidateModel;
    try {
      await consumeLineStream(response.body, async (line) => {
        if (!line.startsWith('data:')) {
          return;
        }
        const jsonPayload = line.slice(5).trim();
        if (!jsonPayload || jsonPayload === '[DONE]') {
          return;
        }
        const parsed = JSON.parse(jsonPayload) as {
          model?: unknown;
          error?: { message?: unknown; metadata?: { raw?: unknown } | null } | string;
          choices?: Array<{ delta?: { content?: unknown } }>;
        };
        if (parsed.error) {
          const errMessage = formatOpenRouterErrorText(200, jsonPayload);
          throw new DomainError('EXTERNAL_SERVICE', errMessage);
        }
        if (typeof parsed.model === 'string' && parsed.model.trim().length > 0) {
          resolvedModel = parsed.model.trim();
        }
        const delta = parsed.choices?.[0]?.delta?.content;
        if (typeof delta === 'string' && delta.length > 0) {
          fullText += delta;
          await params.callbacks.onDelta?.(delta);
        }
      });
    } catch (error) {
      if (params.allowFallback && fullText.length === 0 && !params.signal.aborted) {
        return null;
      }
      throw error;
    }

    if (fullText.trim().length === 0) {
      if (params.allowFallback) {
        return null;
      }
      throw new DomainError('EXTERNAL_SERVICE', 'OpenRouter returned an empty response.');
    }

    return {
      markdown: fullText.trim(),
      provider: 'openrouter',
      model: resolvedModel
    };
  }
}
