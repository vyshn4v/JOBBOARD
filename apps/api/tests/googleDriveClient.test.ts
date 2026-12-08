import test from 'node:test';
import assert from 'node:assert/strict';
import { DomainError } from '../src/domain/errors/DomainError.js';
import { GoogleDriveClient } from '../src/infrastructure/google/GoogleDriveClient.js';

test('GoogleDriveClient reuses existing folder when found in Drive search', async () => {
  const calls: Array<{ url: string; method: string }> = [];
  const fakeFetch: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    calls.push({ url, method: init?.method ?? 'GET' });
    return new Response(
      JSON.stringify({
        files: [{ id: 'existing-folder-123', name: 'JOBBOARD Resumes' }]
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };

  const client = new GoogleDriveClient(fakeFetch);
  const folderId = await client.ensureResumesFolder('access-token-1', 'JOBBOARD Resumes');

  assert.equal(folderId, 'existing-folder-123');
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.method, 'GET');
});

test('GoogleDriveClient creates JOBBOARD Resumes folder when missing', async () => {
  const calls: Array<{ url: string; method: string; body?: string | undefined }> = [];
  const fakeFetch: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const method = init?.method ?? 'GET';
    const body = typeof init?.body === 'string' ? init.body : undefined;
    calls.push({ url, method, body });

    if (method === 'GET') {
      return new Response(JSON.stringify({ files: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    return new Response(JSON.stringify({ id: 'created-folder-456' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  };

  const client = new GoogleDriveClient(fakeFetch);
  const folderId = await client.ensureResumesFolder('access-token-1', 'JOBBOARD Resumes');

  assert.equal(folderId, 'created-folder-456');
  assert.equal(calls.length, 2);
  assert.equal(calls[1]?.method, 'POST');
  assert.ok(calls[1]?.body?.includes('application/vnd.google-apps.folder'));
});

test('GoogleDriveClient initiates resumable upload session and returns Location header URL', async () => {
  let capturedHeaders: Record<string, string> = {};
  let capturedBody = '';

  const fakeFetch: typeof fetch = async (_input, init) => {
    const headers = init?.headers as Record<string, string>;
    capturedHeaders = headers;
    capturedBody = typeof init?.body === 'string' ? init.body : '';
    return new Response(null, {
      status: 200,
      headers: {
        Location: 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=abc999'
      }
    });
  };

  const client = new GoogleDriveClient(fakeFetch);
  const uploadUrl = await client.createResumableUploadUrl({
    accessToken: 'token-xyz',
    folderId: 'folder-abc',
    fileName: 'resume-v4.pdf',
    mimeType: 'application/pdf',
    fileSizeBytes: 245760,
    origin: 'http://localhost:4000'
  });

  assert.equal(
    uploadUrl,
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=abc999'
  );
  assert.equal(capturedHeaders.Origin, 'http://localhost:4000');
  assert.equal(capturedHeaders['X-Upload-Content-Type'], 'application/pdf');
  assert.equal(capturedHeaders['X-Upload-Content-Length'], '245760');
  assert.ok(capturedBody.includes('folder-abc'));
});

test('GoogleDriveClient reads file metadata and maps 401 and 404 responses', async () => {
  const clientOk = new GoogleDriveClient(async () =>
    new Response(
      JSON.stringify({
        id: 'drive-file-1',
        name: 'backend-cv.pdf',
        mimeType: 'application/pdf',
        size: '512000',
        webViewLink: 'https://drive.google.com/file/d/drive-file-1/view'
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )
  );

  const meta = await clientOk.getFileMetadata('token', 'drive-file-1');
  assert.equal(meta.id, 'drive-file-1');
  assert.equal(meta.sizeBytes, 512000);
  assert.equal(meta.webViewLink, 'https://drive.google.com/file/d/drive-file-1/view');

  const clientNotFound = new GoogleDriveClient(async () => new Response(null, { status: 404 }));
  await assert.rejects(
    () => clientNotFound.getFileMetadata('token', 'missing-id'),
    (err) => err instanceof DomainError && err.code === 'NOT_FOUND'
  );

  const clientUnauthorized = new GoogleDriveClient(async () => new Response(null, { status: 401 }));
  await assert.rejects(
    () => clientUnauthorized.getFileMetadata('expired', 'drive-file-1'),
    (err) => err instanceof DomainError && err.code === 'UNAUTHORIZED'
  );

  const clientInsufficientScope = new GoogleDriveClient(async () =>
    new Response(
      JSON.stringify({
        error: {
          message: 'Request had insufficient authentication scopes.',
          errors: [{ reason: 'insufficientPermissions' }]
        }
      }),
      { status: 403, headers: { 'Content-Type': 'application/json' } }
    )
  );
  await assert.rejects(
    () =>
      clientInsufficientScope.createResumableUploadUrl({
        accessToken: 'token',
        folderId: 'folder-1',
        fileName: 'cv.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 1000,
        origin: 'http://localhost:4000'
      }),
    (err) => err instanceof DomainError && err.code === 'UNAUTHORIZED'
  );

  const clientDisabledApi = new GoogleDriveClient(async () =>
    new Response(
      JSON.stringify({
        error: {
          message: 'Google Drive API has not been used in project 123 before or it is disabled.',
          errors: [{ reason: 'accessNotConfigured' }]
        }
      }),
      { status: 403, headers: { 'Content-Type': 'application/json' } }
    )
  );
  await assert.rejects(
    () => clientDisabledApi.getFileMetadata('token', 'drive-file-1'),
    (err) =>
      err instanceof DomainError &&
      err.code === 'EXTERNAL_SERVICE' &&
      err.message.includes('Google Drive API is not enabled')
  );
});
