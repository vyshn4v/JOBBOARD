import type {
  CreateInterviewQuestionInput,
  GenerateInterviewSolutionInput,
  GenerateInterviewSolutionResultDto,
  InterviewAiStatusDto,
  InterviewBankSort,
  InterviewDifficulty,
  InterviewQuestionDto,
  InterviewQuestionListResponseDto,
  InterviewSolutionFilter,
  InterviewTagMatchMode,
  InterviewTagOptionDto,
  UpdateInterviewQuestionInput
} from '../types/index.js';
import { ApiRequestError, apiRequest } from './client.js';

export function hasInterviewSolution(
  question: Pick<InterviewQuestionDto, 'solutionMarkdown'> | null | undefined
): boolean {
  return Boolean(
    question &&
      typeof question.solutionMarkdown === 'string' &&
      question.solutionMarkdown.trim().length > 0
  );
}

export interface InterviewBankFiltersInput {
  query?: string | undefined;
  tags?: string[] | undefined;
  tagMode?: InterviewTagMatchMode | undefined;
  solution?: InterviewSolutionFilter | undefined;
  difficulty?: InterviewDifficulty | 'ALL' | undefined;
  sort?: InterviewBankSort | undefined;
}

export function fetchInterviewQuestions(
  filters?: InterviewBankFiltersInput,
  signal?: AbortSignal
): Promise<InterviewQuestionListResponseDto> {
  const params = new URLSearchParams();
  if (filters?.query && filters.query.trim().length > 0) {
    params.set('q', filters.query.trim());
  }
  if (filters?.tags && filters.tags.length > 0) {
    params.set('tags', filters.tags.join(','));
  }
  if (filters?.tagMode) {
    params.set('tagMode', filters.tagMode);
  }
  if (filters?.solution && filters.solution !== 'ALL') {
    params.set('solution', filters.solution);
  }
  if (filters?.difficulty && filters.difficulty !== 'ALL') {
    params.set('difficulty', filters.difficulty);
  }
  if (filters?.sort) {
    params.set('sort', filters.sort);
  }
  const suffix = params.toString() ? `?${params.toString()}` : '';
  return apiRequest<InterviewQuestionListResponseDto>(
    `/api/interview-questions${suffix}`,
    signal ? { signal } : {}
  );
}

export function fetchInterviewTags(signal?: AbortSignal): Promise<InterviewTagOptionDto[]> {
  return apiRequest<InterviewTagOptionDto[]>(
    '/api/interview-questions/tags',
    signal ? { signal } : {}
  );
}

export function fetchInterviewAiStatus(signal?: AbortSignal): Promise<InterviewAiStatusDto> {
  return apiRequest<InterviewAiStatusDto>(
    '/api/interview-questions/ai-status',
    signal ? { signal } : {}
  );
}

export function fetchInterviewQuestionById(
  questionId: string,
  signal?: AbortSignal
): Promise<InterviewQuestionDto> {
  return apiRequest<InterviewQuestionDto>(
    `/api/interview-questions/${encodeURIComponent(questionId)}`,
    signal ? { signal } : {}
  );
}

export function createInterviewQuestion(
  input: CreateInterviewQuestionInput
): Promise<InterviewQuestionDto> {
  return apiRequest<InterviewQuestionDto>('/api/interview-questions', {
    method: 'POST',
    body: input
  });
}

export function updateInterviewQuestion(
  questionId: string,
  input: UpdateInterviewQuestionInput
): Promise<InterviewQuestionDto> {
  return apiRequest<InterviewQuestionDto>(
    `/api/interview-questions/${encodeURIComponent(questionId)}`,
    {
      method: 'PATCH',
      body: input
    }
  );
}

export function deleteInterviewQuestion(questionId: string): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>(
    `/api/interview-questions/${encodeURIComponent(questionId)}`,
    {
      method: 'DELETE'
    }
  );
}

export interface StreamSolutionCallbacks {
  signal?: AbortSignal | undefined;
  onStart?: (() => void) | undefined;
  onDelta?: ((delta: string) => void) | undefined;
}

function parseSseBlock(block: string): { event: string; data: string } | null {
  const lines = block.split('\n');
  let eventName = 'message';
  const dataLines: string[] = [];

  for (const rawLine of lines) {
    if (rawLine.startsWith(':') || rawLine.trim().length === 0) {
      continue;
    }
    if (rawLine.startsWith('event:')) {
      eventName = rawLine.slice(6).trim();
    } else if (rawLine.startsWith('data:')) {
      dataLines.push(rawLine.slice(5).trimStart());
    }
  }

  if (dataLines.length === 0) {
    return null;
  }
  return {
    event: eventName,
    data: dataLines.join('\n')
  };
}

export async function generateInterviewSolutionStream(
  questionId: string,
  input: GenerateInterviewSolutionInput,
  callbacks: StreamSolutionCallbacks = {}
): Promise<GenerateInterviewSolutionResultDto> {
  const init: RequestInit = {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream'
    },
    body: JSON.stringify(input)
  };
  if (callbacks.signal !== undefined) {
    init.signal = callbacks.signal;
  }

  const response = await fetch(
    `/api/interview-questions/${encodeURIComponent(questionId)}/solution`,
    init
  );

  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('text/event-stream')) {
    const rawText = await response.text();
    let parsed: unknown = null;
    if (rawText.length > 0) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = null;
      }
    }
    if (!response.ok) {
      const errShape = parsed as { error?: unknown; code?: unknown } | null;
      throw new ApiRequestError(
        response.status,
        typeof errShape?.code === 'string' ? errShape.code : 'REQUEST_FAILED',
        typeof errShape?.error === 'string'
          ? errShape.error
          : `Request failed with status ${response.status}`
      );
    }
    return parsed as GenerateInterviewSolutionResultDto;
  }

  if (!response.body) {
    throw new ApiRequestError(502, 'EXTERNAL_SERVICE', 'Empty response stream from server.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalResult: GenerateInterviewSolutionResultDto | null = null;

  const processBlock = (block: string) => {
    const parsedEvent = parseSseBlock(block);
    if (!parsedEvent) {
      return;
    }
    if (parsedEvent.event === 'start') {
      callbacks.onStart?.();
      return;
    }
    const payload = JSON.parse(parsedEvent.data) as Record<string, unknown>;
    if (parsedEvent.event === 'chunk') {
      if (typeof payload.delta === 'string' && payload.delta.length > 0) {
        callbacks.onDelta?.(payload.delta);
      }
      return;
    }
    if (parsedEvent.event === 'done') {
      finalResult = payload as unknown as GenerateInterviewSolutionResultDto;
      return;
    }
    if (parsedEvent.event === 'error') {
      throw new ApiRequestError(
        502,
        typeof payload.code === 'string' ? payload.code : 'EXTERNAL_SERVICE',
        typeof payload.error === 'string' ? payload.error : 'AI solution generation failed.'
      );
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        break;
      }
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
      let boundaryIndex = buffer.indexOf('\n\n');
      while (boundaryIndex !== -1) {
        const block = buffer.slice(0, boundaryIndex);
        buffer = buffer.slice(boundaryIndex + 2);
        processBlock(block);
        boundaryIndex = buffer.indexOf('\n\n');
      }
    }

    buffer += decoder.decode().replace(/\r\n/g, '\n');
    if (buffer.trim().length > 0) {
      processBlock(buffer.trim());
    }
  } finally {
    reader.releaseLock();
  }

  if (!finalResult) {
    throw new ApiRequestError(
      502,
      'EXTERNAL_SERVICE',
      'AI stream ended before the solution was persisted.'
    );
  }
  return finalResult;
}
