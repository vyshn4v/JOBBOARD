import { DomainError } from '../../../domain/errors/DomainError.js';
import type { UserRepository } from '../../../domain/repositories/UserRepository.js';
import type { DriveStoragePort } from '../../../domain/services/DriveStoragePort.js';
import type { CachePort } from '../../../domain/services/CachePort.js';
import { cacheScopes, invalidateCacheScopes } from '../../cache/cacheKeys.js';
import type { ResolveGoogleAccessTokenUseCase } from '../auth/ResolveGoogleAccessTokenUseCase.js';

export interface DriveFolderInfo {
  folderId: string | null;
  folderUrl: string | null;
  source: 'env' | 'user' | 'created' | 'unset';
}

function buildDriveFolderUrl(folderId: string | null): string | null {
  return folderId ? `https://drive.google.com/drive/folders/${folderId}` : null;
}

function normalizeDriveFolderId(rawValue: string): string {
  const trimmed = rawValue.trim();
  if (trimmed.length === 0) {
    return '';
  }
  const folderUrlMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (folderUrlMatch?.[1]) {
    return folderUrlMatch[1];
  }
  return trimmed;
}

export class EnsureDriveFolderUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly driveStorage: DriveStoragePort,
    private readonly resolveAccessToken: ResolveGoogleAccessTokenUseCase,
    private readonly configuredFolderId: string,
    private readonly defaultFolderName = 'JOBBOARD Resumes',
    private readonly cache?: CachePort
  ) {}

  async getStatus(userId: string): Promise<DriveFolderInfo> {
    const envFolderId = normalizeDriveFolderId(this.configuredFolderId);
    if (envFolderId.length > 0) {
      return {
        folderId: envFolderId,
        folderUrl: buildDriveFolderUrl(envFolderId),
        source: 'env'
      };
    }

    const user = await this.users.findById(userId);
    if (!user) {
      throw new DomainError('UNAUTHORIZED', 'Authenticated user not found.');
    }

    const savedFolderId = user.driveFolderId?.trim() ?? '';
    if (savedFolderId.length > 0) {
      return {
        folderId: savedFolderId,
        folderUrl: buildDriveFolderUrl(savedFolderId),
        source: 'user'
      };
    }

    return {
      folderId: null,
      folderUrl: null,
      source: 'unset'
    };
  }

  async ensure(userId: string, sessionId: string): Promise<DriveFolderInfo> {
    const existing = await this.getStatus(userId);
    if (existing.folderId) {
      return existing;
    }

    const accessToken = await this.resolveAccessToken.execute(sessionId);
    const folderId = await this.driveStorage.ensureResumesFolder(
      accessToken,
      this.defaultFolderName
    );
    await this.users.updateDriveFolderId(userId, folderId);
    await invalidateCacheScopes(this.cache, [cacheScopes.authUser(userId)]);

    return {
      folderId,
      folderUrl: buildDriveFolderUrl(folderId),
      source: 'created'
    };
  }
}
