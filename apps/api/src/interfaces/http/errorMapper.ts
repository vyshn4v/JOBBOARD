import { DomainError, type DomainErrorCode } from '../../domain/errors/DomainError.js';

const STATUS_BY_CODE: Record<DomainErrorCode, number> = {
  VALIDATION: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  EXTERNAL_SERVICE: 502
};

export interface HttpErrorPayload {
  statusCode: number;
  body: {
    error: string;
    code: string;
  };
}

export function mapErrorToHttp(error: unknown): HttpErrorPayload {
  if (error instanceof DomainError) {
    return {
      statusCode: STATUS_BY_CODE[error.code],
      body: {
        error: error.message,
        code: error.code
      }
    };
  }

  return {
    statusCode: 500,
    body: {
      error: 'Internal server error',
      code: 'INTERNAL_ERROR'
    }
  };
}
