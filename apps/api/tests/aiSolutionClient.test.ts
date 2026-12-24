import assert from 'node:assert/strict';
import test from 'node:test';
import { DomainError } from '../src/domain/errors/DomainError.js';
import {
  AiSolutionClient,
  DEFAULT_OPENROUTER_MODEL
} from '../src/infrastructure/ai/AiSolutionClient.js';

function streamFromStrings(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    }
  });
}

test('AiSolutionClient defaults to z-ai/glm-5.3:free and reports configured vs unconfigured status', async () => {
  assert.equal(DEFAULT_OPENROUTER_MODEL, 'z-ai/glm-5.3:free');

  const unconfigured = new AiSolutionClient({});
  const unconfiguredStatus = await unconfigured.getStatus();
  assert.equal(unconfiguredStatus.available, false);
  assert.equal(unconfiguredStatus.provider, 'unconfigured');
  assert.equal(unconfiguredStatus.model, 'z-ai/glm-5.3:free');
  assert.ok(unconfiguredStatus.availableModels.includes('z-ai/glm-5.3:free'));

  let modelsFetchCount = 0;
  const configured = new AiSolutionClient(
    {
      openrouterApiKey: 'or-test-key',
      openrouterModels: 'qwen/qwen3-coder, deepseek/deepseek-chat-v3.1'
    },
    async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      assert.equal(url, 'https://openrouter.ai/api/v1/models');
      modelsFetchCount += 1;
      return new Response(
        JSON.stringify({
          data: [
            { id: 'z-ai/glm-5.3:free' },
            { id: 'anthropic/claude-sonnet-4.6' },
            { id: '~hidden/alias' }
          ]
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
  );

  const firstStatus = await configured.getStatus();
  assert.equal(firstStatus.available, true);
  assert.equal(firstStatus.provider, 'openrouter');
  assert.equal(firstStatus.model, 'z-ai/glm-5.3:free');
  assert.equal(firstStatus.availableModels[0], 'z-ai/glm-5.3:free');
  assert.ok(firstStatus.availableModels.includes('qwen/qwen3-coder'));
  assert.ok(firstStatus.availableModels.includes('anthropic/claude-sonnet-4.6'));
  assert.equal(firstStatus.availableModels.includes('~hidden/alias'), false);

  await configured.getStatus();
  assert.equal(modelsFetchCount, 1);
});

test('AiSolutionClient streams OpenRouter responses for z-ai/glm-5.3:free and falls back cleanly', async () => {
  const captured: {
    headers: Headers | null;
    url: string;
    body: Record<string, unknown> | null;
  } = {
    headers: null,
    url: '',
    body: null
  };

  const client = new AiSolutionClient(
    {
      appOrigin: 'https://jobboard.vyshnavpc.com',
      openrouterApiKey: 'or-test-key'
    },
    async (input, init) => {
      captured.url = typeof input === 'string' ? input : input.toString();
      captured.headers = new Headers(init?.headers);
      captured.body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      return new Response(
        streamFromStrings([
          ': OPENROUTER PROCESSING\n\n',
          'data: {"model":"z-ai/glm-5.3:free","choices":[{"delta":{"reasoning":"thinking"}}]}\n\n',
          'data: {"model":"z-ai/glm-5.3:free","choices":[{"delta":{"content":"Use "}}]}\n\n',
          'data: {"model":"z-ai/glm-5.3:free","choices":[{"delta":{"content":"JOINs."}}]}\n\n',
          'data: [DONE]\n\n'
        ]),
        { status: 200, headers: { 'Content-Type': 'text/event-stream' } }
      );
    }
  );

  const deltas: string[] = [];
  const result = await client.generateSolution(
    {
      title: 'Explain SQL joins',
      promptDetails: null,
      difficulty: 'EASY',
      tags: [{ slug: 'sql', label: 'sql' }],
      customInstruction: null,
      model: null
    },
    {
      onDelta: (chunk) => {
        deltas.push(chunk);
      }
    }
  );

  assert.equal(captured.url, 'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(captured.headers?.get('authorization'), 'Bearer or-test-key');
  assert.equal(captured.headers?.get('http-referer'), 'https://jobboard.vyshnavpc.com');
  assert.equal(captured.headers?.get('x-title'), 'JOBBOARD');
  assert.equal(captured.body?.model, 'z-ai/glm-5.3:free');
  assert.equal(captured.body?.temperature, 0.1);
  assert.equal('reasoning' in (captured.body ?? {}), false);
  assert.deepEqual(deltas, ['Use ', 'JOINs.']);
  assert.equal(result.markdown, 'Use JOINs.');
  assert.equal(result.provider, 'openrouter');
  assert.equal(result.model, 'z-ai/glm-5.3:free');

  const attemptedModels: string[] = [];
  const fallbackClient = new AiSolutionClient(
    { openrouterApiKey: 'or-key' },
    async (_input, init) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      attemptedModels.push(String(body.model));
      if (attemptedModels.length === 1) {
        return new Response(
          JSON.stringify({
            error: {
              message: 'Provider returned error',
              code: 429,
              metadata: { raw: 'z-ai/glm-5.3:free is temporarily rate-limited upstream' }
            }
          }),
          { status: 429, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        streamFromStrings([
          'data: {"model":"nvidia/nemotron-3-ultra-550b-a55b:free","choices":[{"delta":{"content":"[2, 4, 6, 8, 10]"}}]}\n\n',
          'data: [DONE]\n\n'
        ]),
        { status: 200, headers: { 'Content-Type': 'text/event-stream' } }
      );
    }
  );

  const fallbackResult = await fallbackClient.generateSolution({
    title: 'js practical',
    promptDetails: 'const nums = [1,2,3,4,5];',
    difficulty: null,
    tags: [{ slug: 'js', label: 'js' }],
    customInstruction: null,
    model: 'z-ai/glm-5.3:free'
  });
  assert.deepEqual(attemptedModels, [
    'z-ai/glm-5.3:free',
    'nvidia/nemotron-3-ultra-550b-a55b:free'
  ]);
  assert.equal(fallbackResult.model, 'nvidia/nemotron-3-ultra-550b-a55b:free');
  assert.equal(fallbackResult.markdown, '[2, 4, 6, 8, 10]');

  let retryCount = 0;
  const retryBodies: Array<Record<string, unknown>> = [];
  const retryClient = new AiSolutionClient(
    { openrouterApiKey: 'or-key' },
    async (_input, init) => {
      retryCount += 1;
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      retryBodies.push(body);
      if (retryCount === 1) {
        return new Response('temperature parameter unsupported', { status: 400 });
      }
      return new Response(
        streamFromStrings([
          'data: {"choices":[{"delta":{"content":"Retried."}}]}\n\n',
          'data: [DONE]\n\n'
        ]),
        { status: 200, headers: { 'Content-Type': 'text/event-stream' } }
      );
    }
  );

  const retryResult = await retryClient.generateSolution({
    title: 'Retry test',
    promptDetails: null,
    difficulty: null,
    tags: [],
    customInstruction: null,
    model: 'openai/gpt-4o-mini'
  });
  assert.equal(retryCount, 2);
  assert.equal('temperature' in (retryBodies[1] ?? {}), false);
  assert.equal(retryResult.markdown, 'Retried.');

  const streamErrorClient = new AiSolutionClient(
    { openrouterApiKey: 'or-key' },
    async () =>
      new Response(
        streamFromStrings([
          'data: {"error":{"message":"Provider rate limit reached"}}\n\n'
        ]),
        { status: 200, headers: { 'Content-Type': 'text/event-stream' } }
      )
  );
  await assert.rejects(
    () =>
      streamErrorClient.generateSolution({
        title: 'Rate limit test',
        promptDetails: null,
        difficulty: null,
        tags: [],
        customInstruction: null,
        model: 'openai/gpt-4o-mini'
      }),
    (err: unknown) =>
      err instanceof DomainError &&
      err.code === 'EXTERNAL_SERVICE' &&
      err.message.includes('Provider rate limit reached')
  );

  const missingKeyClient = new AiSolutionClient({});
  await assert.rejects(
    () =>
      missingKeyClient.generateSolution({
        title: 'Missing key',
        promptDetails: null,
        difficulty: null,
        tags: [],
        customInstruction: null,
        model: null
      }),
    (err: unknown) =>
      err instanceof DomainError &&
      err.code === 'EXTERNAL_SERVICE' &&
      err.message.includes('OPENROUTER_API_KEY')
  );
});
