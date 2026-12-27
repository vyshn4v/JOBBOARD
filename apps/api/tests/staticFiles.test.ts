import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import type { AppEnv } from '../src/infrastructure/config/env.js';
import { createAppServer } from '../src/interfaces/http/server.js';

const baseEnv: AppEnv = {
  port: 0,
  nodeEnv: 'production',
  appOrigin: 'http://localhost:4000',
  databaseUrl: '',
  allowedGoogleEmail: 'vyshnavpcnaravoor@gmail.com',
  googleClientId: '',
  googleClientSecret: '',
  googleRedirectUri: 'http://localhost:4000/api/auth/google/callback',
  googleDriveFolderId: '',
  sessionSecret: 'static-test-secret-0123456789'
};

test('static file handler serves built assets, SPA fallback routes, and protects /api and traversal', async () => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'jobboard-static-'));
  await fs.mkdir(path.join(tempDir, 'assets'), { recursive: true });
  await fs.mkdir(path.join(tempDir, 'downloads'), { recursive: true });
  await fs.writeFile(
    path.join(tempDir, 'index.html'),
    '<!DOCTYPE html><html><body><div id="root">jobboard</div></body></html>',
    'utf8'
  );
  await fs.writeFile(
    path.join(tempDir, 'assets', 'app-abc123.js'),
    'console.log("jobboard");',
    'utf8'
  );
  await fs.writeFile(path.join(tempDir, 'downloads', 'jobboard.apk'), 'apk-bytes', 'utf8');

  const server = createAppServer({
    env: baseEnv,
    pool: null,
    databaseHealth: { checkConnectivity: async () => 'not_configured' },
    staticDir: tempDir
  });

  await new Promise<void>((resolve) => server.listen(0, resolve));

  try {
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const baseUrl = `http://127.0.0.1:${address.port}`;

    const rootRes = await fetch(`${baseUrl}/`);
    assert.equal(rootRes.status, 200);
    assert.equal(rootRes.headers.get('cache-control'), 'no-cache');
    assert.ok((await rootRes.text()).includes('jobboard'));

    const spaRes = await fetch(`${baseUrl}/jobs/12345`);
    assert.equal(spaRes.status, 200);
    assert.ok(spaRes.headers.get('content-type')?.includes('text/html'));
    assert.ok((await spaRes.text()).includes('jobboard'));

    const loginRes = await fetch(`${baseUrl}/login?error=unauthorized_email`);
    assert.equal(loginRes.status, 200);
    assert.ok((await loginRes.text()).includes('jobboard'));

    const assetRes = await fetch(`${baseUrl}/assets/app-abc123.js`);
    assert.equal(assetRes.status, 200);
    assert.equal(assetRes.headers.get('cache-control'), 'public, max-age=31536000, immutable');
    assert.equal(await assetRes.text(), 'console.log("jobboard");');

    const missingAssetRes = await fetch(`${baseUrl}/assets/missing.js`);
    assert.equal(missingAssetRes.status, 404);

    const apiMissingRes = await fetch(`${baseUrl}/api/nonexistent`);
    assert.equal(apiMissingRes.status, 404);
    const apiMissingJson = (await apiMissingRes.json()) as { code: string };
    assert.equal(apiMissingJson.code, 'NOT_FOUND');

    const apkRes = await fetch(`${baseUrl}/downloads/jobboard.apk`);
    assert.equal(apkRes.status, 200);
    assert.equal(apkRes.headers.get('content-type'), 'application/vnd.android.package-archive');
    assert.equal(apkRes.headers.get('content-disposition'), 'attachment; filename="jobboard.apk"');
    assert.equal(apkRes.headers.get('cache-control'), 'no-cache');
    assert.equal(await apkRes.text(), 'apk-bytes');

    const traversalRes = await fetch(`${baseUrl}/%2e%2e/package.json`);
    assert.equal(traversalRes.status, 404);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});
