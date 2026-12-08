import assert from 'node:assert/strict';
import test from 'node:test';
import { GetHealthStatusUseCase } from '../src/application/useCases/health/GetHealthStatusUseCase.js';
import { HttpRouter } from '../src/interfaces/http/router.js';

test('GetHealthStatusUseCase reports ok when database connects or is unconfigured', async () => {
  const useCase = new GetHealthStatusUseCase(
    { async checkConnectivity() { return 'connected'; } },
    () => ({ rssMb: 42.5, heapUsedMb: 18.2, uptimeSeconds: 12 })
  );

  const result = await useCase.execute();
  assert.equal(result.status, 'ok');
  assert.equal(result.service, 'jobboard-api');
  assert.equal(result.database, 'connected');
  assert.equal(result.rssMb, 42.5);
});

test('GetHealthStatusUseCase reports degraded on database error', async () => {
  const useCase = new GetHealthStatusUseCase(
    { async checkConnectivity() { return 'error'; } },
    () => ({ rssMb: 45, heapUsedMb: 20, uptimeSeconds: 5 })
  );

  const result = await useCase.execute();
  assert.equal(result.status, 'degraded');
  assert.equal(result.database, 'error');
});

test('HttpRouter matches parameterized routes and extracts decoded params', async () => {
  const router = new HttpRouter();
  let capturedId = '';
  router.register('GET', '/api/jobs/:id', async (ctx) => {
    capturedId = ctx.params.id ?? '';
  });

  const fakeUrl = new URL('http://localhost/api/jobs/job-123');
  const matched = await router.dispatch({
    req: { method: 'GET' } as never,
    res: {} as never,
    url: fakeUrl,
    params: {},
    auth: null
  });

  assert.equal(matched, true);
  assert.equal(capturedId, 'job-123');
});
