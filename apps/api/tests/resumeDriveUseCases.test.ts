import test from 'node:test';
import assert from 'node:assert/strict';
import type { CreateResumeInput, ResumeDto } from '@jobboard/shared';
import { ResolveGoogleAccessTokenUseCase } from '../src/application/useCases/auth/ResolveGoogleAccessTokenUseCase.js';
import { CreateResumeUploadSessionUseCase } from '../src/application/useCases/resumes/CreateResumeUploadSessionUseCase.js';
import { EnsureDriveFolderUseCase } from '../src/application/useCases/resumes/EnsureDriveFolderUseCase.js';
import { CreateResumeUseCase } from '../src/application/useCases/resumes/ResumeUseCases.js';
import type { AuthSession } from '../src/domain/entities/AuthSession.js';
import type { User } from '../src/domain/entities/User.js';
import { DomainError } from '../src/domain/errors/DomainError.js';
import type { AuthSessionRepository } from '../src/domain/repositories/AuthSessionRepository.js';
import type { ResumeRepository } from '../src/domain/repositories/ResumeRepository.js';
import type { UserRepository } from '../src/domain/repositories/UserRepository.js';
import type { DriveStoragePort } from '../src/domain/services/DriveStoragePort.js';
import type { GoogleOAuthPort } from '../src/domain/services/GoogleOAuthPort.js';
import { AesGcmCipher } from '../src/infrastructure/security/AesGcmCipher.js';

function setupDriveHarness(initialDriveFolderId: string | null, tokenExpired = false) {
  const cipher = new AesGcmCipher('drive-test-secret-key');
  let user: User = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'vyshnavpcnaravoor@gmail.com',
    fullName: 'Vyshnav P C',
    avatarUrl: null,
    driveFolderId: initialDriveFolderId,
    createdAt: new Date(),
    updatedAt: new Date()
  };

  let session: AuthSession = {
    id: '22222222-2222-4222-8222-222222222222',
    userId: user.id,
    encryptedAccessToken: cipher.encrypt('initial-access-token'),
    encryptedRefreshToken: cipher.encrypt('saved-refresh-token'),
    accessTokenExpiresAt: tokenExpired
      ? new Date(Date.now() - 10_000)
      : new Date(Date.now() + 3600_000),
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + 86_400_000)
  };

  const savedResumes: ResumeDto[] = [];
  let folderEnsureCalls = 0;

  const users: UserRepository = {
    findById: async (userId) => (user.id === userId ? user : null),
    findByEmail: async () => user,
    upsertByEmail: async () => user,
    updateDriveFolderId: async (userId, folderId) => {
      if (user.id === userId) {
        user = { ...user, driveFolderId: folderId };
      }
    }
  };

  const authSessions: AuthSessionRepository = {
    create: async () => session,
    findActiveById: async (id) => (session.id === id ? session : null),
    updateAccessToken: async (id, encryptedAccessToken, accessTokenExpiresAt) => {
      if (session.id === id) {
        session = { ...session, encryptedAccessToken, accessTokenExpiresAt };
      }
    },
    deleteById: async () => {}
  };

  const googleOAuth: GoogleOAuthPort = {
    buildAuthorizationUrl: () => '',
    exchangeCode: async () => ({
      accessToken: 'exchanged',
      refreshToken: null,
      expiresInSeconds: 3600
    }),
    refreshAccessToken: async (refreshToken) => {
      assert.equal(refreshToken, 'saved-refresh-token');
      return { accessToken: 'fresh-access-token', expiresInSeconds: 3600 };
    },
    fetchUserProfile: async () => ({
      email: user.email,
      emailVerified: true,
      name: user.fullName,
      picture: null
    })
  };

  const driveStorage: DriveStoragePort = {
    ensureResumesFolder: async () => {
      folderEnsureCalls += 1;
      return 'auto-created-folder-789';
    },
    createResumableUploadUrl: async (params) =>
      `https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&folder=${params.folderId}&name=${encodeURIComponent(params.fileName)}`,
    getFileMetadata: async (_token, fileId) => ({
      id: fileId,
      name: 'Backend-Resume.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 345600,
      webViewLink: `https://drive.google.com/file/d/${fileId}/view`
    })
  };

  const resumes: ResumeRepository = {
    listByUser: async () => savedResumes,
    findById: async (_uid, id) => savedResumes.find((r) => r.id === id) ?? null,
    create: async (_uid, input) => {
      const dto: ResumeDto = {
        id: `33333333-3333-4333-8333-33333333333${savedResumes.length + 1}`,
        title: input.title,
        fileName: input.fileName,
        mimeType: input.mimeType,
        fileSizeBytes: input.fileSizeBytes,
        driveFileId: input.driveFileId,
        driveUrl: input.driveUrl,
        createdAt: new Date().toISOString()
      };
      savedResumes.push(dto);
      return dto;
    }
  };

  const resolveToken = new ResolveGoogleAccessTokenUseCase(authSessions, googleOAuth, cipher);

  return {
    users,
    driveStorage,
    resumes,
    resolveToken,
    getUser: () => user,
    getSession: () => session,
    getFolderEnsureCalls: () => folderEnsureCalls,
    decryptAccessToken: (encrypted: string) => cipher.decrypt(encrypted)
  };
}

test('EnsureDriveFolderUseCase auto-creates folder once, saves on user, and refreshes expired token', async () => {
  const harness = setupDriveHarness(null, true);
  const ensureFolder = new EnsureDriveFolderUseCase(
    harness.users,
    harness.driveStorage,
    harness.resolveToken,
    ''
  );

  const created = await ensureFolder.ensure(harness.getUser().id, harness.getSession().id);
  assert.equal(created.folderId, 'auto-created-folder-789');
  assert.equal(created.source, 'created');
  assert.equal(harness.getUser().driveFolderId, 'auto-created-folder-789');
  assert.equal(
    harness.decryptAccessToken(harness.getSession().encryptedAccessToken),
    'fresh-access-token'
  );

  const reused = await ensureFolder.ensure(harness.getUser().id, harness.getSession().id);
  assert.equal(reused.folderId, 'auto-created-folder-789');
  assert.equal(reused.source, 'user');
  assert.equal(harness.getFolderEnsureCalls(), 1);
});

test('EnsureDriveFolderUseCase prioritizes configured GOOGLE_DRIVE_FOLDER_ID over Drive lookup', async () => {
  const harness = setupDriveHarness('saved-user-folder-999', false);
  const ensureFolder = new EnsureDriveFolderUseCase(
    harness.users,
    harness.driveStorage,
    harness.resolveToken,
    'https://drive.google.com/drive/folders/env-folder-id-111'
  );

  const result = await ensureFolder.ensure(harness.getUser().id, harness.getSession().id);
  assert.equal(result.folderId, 'env-folder-id-111');
  assert.equal(result.source, 'env');
  assert.equal(harness.getFolderEnsureCalls(), 0);
});

test('CreateResumeUploadSessionUseCase validates MIME type and file size limits', async () => {
  const harness = setupDriveHarness('folder-xyz', false);
  const ensureFolder = new EnsureDriveFolderUseCase(
    harness.users,
    harness.driveStorage,
    harness.resolveToken,
    ''
  );
  const uploadSessionUseCase = new CreateResumeUploadSessionUseCase(
    ensureFolder,
    harness.resolveToken,
    harness.driveStorage
  );

  await assert.rejects(
    () =>
      uploadSessionUseCase.execute(
        harness.getUser().id,
        harness.getSession().id,
        'http://localhost:4000',
        { fileName: 'script.sh', mimeType: 'text/plain', fileSizeBytes: 1024 }
      ),
    (err) => err instanceof DomainError && err.code === 'VALIDATION'
  );

  await assert.rejects(
    () =>
      uploadSessionUseCase.execute(
        harness.getUser().id,
        harness.getSession().id,
        'http://localhost:4000',
        {
          fileName: 'huge.pdf',
          mimeType: 'application/pdf',
          fileSizeBytes: 11 * 1024 * 1024
        }
      ),
    (err) => err instanceof DomainError && err.code === 'VALIDATION'
  );

  const validSession = await uploadSessionUseCase.execute(
    harness.getUser().id,
    harness.getSession().id,
    'http://localhost:4000',
    {
      fileName: 'folders/cv.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 42000
    }
  );
  assert.equal(validSession.folderId, 'folder-xyz');
  assert.ok(validSession.uploadUrl.includes('cv.pdf'));
});

test('CreateResumeUseCase saves both Drive-verified uploads and manual Drive URLs', async () => {
  const harness = setupDriveHarness('folder-xyz', false);
  const createResume = new CreateResumeUseCase(
    harness.resumes,
    harness.driveStorage,
    harness.resolveToken
  );

  const uploadedInput: CreateResumeInput = {
    title: 'Backend Staff CV',
    driveFileId: 'drive-id-987'
  };
  const uploadedResume = await createResume.execute(
    harness.getUser().id,
    harness.getSession().id,
    uploadedInput
  );
  assert.equal(uploadedResume.driveUrl, 'https://drive.google.com/file/d/drive-id-987/view');
  assert.equal(uploadedResume.fileSizeBytes, 345600);

  const manualResume = await createResume.execute(
    harness.getUser().id,
    harness.getSession().id,
    {
      title: 'Platform Portfolio Resume',
      driveUrl: 'https://drive.google.com/file/d/manual-drive-id/view?usp=sharing'
    }
  );
  assert.equal(manualResume.driveFileId, 'manual-drive-id');
  assert.equal(
    manualResume.driveUrl,
    'https://drive.google.com/file/d/manual-drive-id/view?usp=sharing'
  );
});
