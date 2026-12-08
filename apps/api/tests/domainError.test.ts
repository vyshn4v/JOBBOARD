import assert from 'node:assert/strict';
import test from 'node:test';
import { DomainError } from '../src/domain/errors/DomainError.js';
import { mapErrorToHttp } from '../src/interfaces/http/errorMapper.js';

test('maps DomainError codes to expected HTTP statuses', () => {
  assert.deepEqual(mapErrorToHttp(new DomainError('VALIDATION', 'Invalid field')), {
    statusCode: 400,
    body: { error: 'Invalid field', code: 'VALIDATION' }
  });
  assert.deepEqual(mapErrorToHttp(new DomainError('UNAUTHORIZED', 'Login required')), {
    statusCode: 401,
    body: { error: 'Login required', code: 'UNAUTHORIZED' }
  });
  assert.deepEqual(mapErrorToHttp(new DomainError('FORBIDDEN', 'Email denied')), {
    statusCode: 403,
    body: { error: 'Email denied', code: 'FORBIDDEN' }
  });
  assert.deepEqual(mapErrorToHttp(new DomainError('NOT_FOUND', 'Missing item')), {
    statusCode: 404,
    body: { error: 'Missing item', code: 'NOT_FOUND' }
  });
});

test('maps unknown errors to 500 without leaking internals', () => {
  assert.deepEqual(mapErrorToHttp(new Error('secret db string')), {
    statusCode: 500,
    body: { error: 'Internal server error', code: 'INTERNAL_ERROR' }
  });
});
