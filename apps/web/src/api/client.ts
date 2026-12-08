export class ApiRequestError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

interface ErrorResponseShape {
  error?: string;
  code?: string;
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
    signal?: AbortSignal;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  const init: RequestInit = {
    method: options.method ?? 'GET',
    credentials: 'include',
    headers
  };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(options.body);
  }
  if (options.signal !== undefined) {
    init.signal = options.signal;
  }

  const response = await fetch(path, init);
  const text = await response.text();
  let parsed: unknown = null;
  if (text.length > 0) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const errPayload = parsed as ErrorResponseShape | null;
    throw new ApiRequestError(
      response.status,
      typeof errPayload?.code === 'string' ? errPayload.code : 'REQUEST_FAILED',
      typeof errPayload?.error === 'string'
        ? errPayload.error
        : `Request failed with status ${response.status}`
    );
  }

  return parsed as T;
}
