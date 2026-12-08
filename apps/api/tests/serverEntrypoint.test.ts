import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { isServerEntrypoint } from '../src/interfaces/http/server.js';

test('isServerEntrypoint matches direct node execution and PM2 pm_exec_path', () => {
  const serverFile = path.resolve('apps/api/dist/interfaces/http/server.js');
  const serverUrl = pathToFileURL(serverFile).href;

  assert.equal(isServerEntrypoint(serverUrl, serverFile, undefined), true);
  assert.equal(
    isServerEntrypoint(serverUrl, '/usr/lib/node_modules/pm2/lib/ProcessContainerFork.js', serverFile),
    true
  );
  assert.equal(
    isServerEntrypoint(serverUrl, path.resolve('apps/api/dist-test/tests/authHttp.test.js'), undefined),
    false
  );
  assert.equal(
    isServerEntrypoint(serverUrl, '/usr/lib/node_modules/pm2/lib/ProcessContainerFork.js', '/tmp/other.js'),
    false
  );
});
