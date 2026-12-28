import type { CreateResumeInput, PaginatedResponseDto, ResumeDto } from '@jobboard/shared';
import { DomainError } from '../../../domain/errors/DomainError.js';
import type {
  ResumeListFilters,
  ResumeRepository
} from '../../../domain/repositories/ResumeRepository.js';
import type { CachePort } from '../../../domain/services/CachePort.js';
import type { DriveStoragePort } from '../../../domain/services/DriveStoragePort.js';
import {
  CACHE_TTLS,
  cacheKeys,
  cacheScopes,
  getOrSetCache,
  invalidateCacheScopes
} from '../../cache/cacheKeys.js';
import {
  normalizeOptionalText,
  normalizeRequiredHttpUrl,
  normalizeRequiredText,
  parseOptionalPagination
} from '../../validation/inputValidators.js';
import type { ResolveGoogleAccessTokenUseCase } from '../auth/ResolveGoogleAccessTokenUseCase.js';
import {
  extractBaseFileName,
  formatVersionedFileName,
  sanitizeResumeFileName
} from './resumeVersioning.js';

function extractDriveFileIdFromUrl(url: string): string | null {
  const pathMatch = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (pathMatch?.[1]) {
    return pathMatch[1];
  }
  try {
    const parsed = new URL(url);
    const idParam = parsed.searchParams.get('id');
    return idParam && idParam.trim().length > 0 ? idParam.trim() : null;
  } catch {
    return null;
  }
}

export class CreateResumeUseCase {
  constructor(
    private readonly resumes: ResumeRepository,
    private readonly driveStorage: DriveStoragePort,
    private readonly resolveAccessToken: ResolveGoogleAccessTokenUseCase,
    private readonly cache?: CachePort
  ) {}

  async execute(
    userId: string,
    sessionId: string,
    input: CreateResumeInput
  ): Promise<ResumeDto> {
    const title = normalizeRequiredText(input.title, 'title');
    const driveFileId = normalizeOptionalText(input.driveFileId);

    if (driveFileId) {
      const accessToken = await this.resolveAccessToken.execute(sessionId);
      const metadata = await this.driveStorage.getFileMetadata(accessToken, driveFileId);
      const fallbackSize =
        typeof input.fileSizeBytes === 'number' &&
        Number.isInteger(input.fileSizeBytes) &&
        input.fileSizeBytes >= 0
          ? input.fileSizeBytes
          : 0;

      const rawFileName = normalizeOptionalText(input.fileName) ?? metadata.name;
      const cleanFileName = sanitizeResumeFileName(rawFileName) || metadata.name;
      const baseFileName = extractBaseFileName(cleanFileName);
      const maxVersion = await this.resumes.getMaxVersionByBaseFileName(userId, baseFileName);
      const requestedVersion =
        typeof input.version === 'number' &&
        Number.isInteger(input.version) &&
        input.version > maxVersion
          ? input.version
          : maxVersion + 1;
      const resolvedFileName =
        /_v\d+(?:\.[^.]+)?$/i.test(cleanFileName)
          ? cleanFileName
          : formatVersionedFileName(cleanFileName, requestedVersion);

      const created = await this.resumes.create(userId, {
        title,
        version: requestedVersion,
        baseFileName,
        fileName: resolvedFileName,
        mimeType: normalizeOptionalText(input.mimeType) ?? metadata.mimeType,
        fileSizeBytes: metadata.sizeBytes > 0 ? metadata.sizeBytes : fallbackSize,
        driveFileId: metadata.id,
        driveUrl: metadata.webViewLink
      });
      await invalidateCacheScopes(this.cache, [
        cacheScopes.resumes(userId),
        cacheScopes.jobs(userId)
      ]);
      return created;
    }

    const rawDriveUrl = normalizeOptionalText(input.driveUrl);
    if (!rawDriveUrl) {
      throw new DomainError('VALIDATION', 'Either driveFileId or driveUrl is required.');
    }

    const driveUrl = normalizeRequiredHttpUrl(rawDriveUrl, 'driveUrl');
    const fileSizeBytes =
      typeof input.fileSizeBytes === 'number' &&
      Number.isInteger(input.fileSizeBytes) &&
      input.fileSizeBytes >= 0
        ? input.fileSizeBytes
        : 0;

    const rawFileName = normalizeOptionalText(input.fileName) ?? title;
    const cleanFileName = sanitizeResumeFileName(rawFileName) || title;
    const baseFileName = extractBaseFileName(cleanFileName);
    const maxVersion = await this.resumes.getMaxVersionByBaseFileName(userId, baseFileName);
    const version = maxVersion + 1;

    const created = await this.resumes.create(userId, {
      title,
      version,
      baseFileName,
      fileName: cleanFileName,
      mimeType: normalizeOptionalText(input.mimeType) ?? 'application/pdf',
      fileSizeBytes,
      driveFileId: extractDriveFileIdFromUrl(driveUrl),
      driveUrl
    });
    await invalidateCacheScopes(this.cache, [
      cacheScopes.resumes(userId),
      cacheScopes.jobs(userId)
    ]);
    return created;
  }
}

export class ListResumesUseCase {
  constructor(
    private readonly resumes: ResumeRepository,
    private readonly cache?: CachePort
  ) {}

  async execute(
    userId: string,
    rawFilters?: {
      query?: string | undefined;
      archived?: string | undefined;
      sort?: string | undefined;
      page?: string | undefined;
      limit?: string | undefined;
    }
  ): Promise<ResumeDto[] | PaginatedResponseDto<ResumeDto>> {
    const filters: ResumeListFilters = {};
    const archived = normalizeOptionalText(rawFilters?.archived);
    if (archived) {
      if (archived !== 'true' && archived !== 'false') {
        throw new DomainError('VALIDATION', 'archived must be true or false.');
      }
      filters.archived = archived === 'true';
    }
    const normalizedQuery = normalizeOptionalText(rawFilters?.query);
    if (normalizedQuery) {
      filters.query = normalizedQuery;
    }
    const sort = normalizeOptionalText(rawFilters?.sort);
    if (sort) {
      if (sort !== 'recent' && sort !== 'title' && sort !== 'version' && sort !== 'apps') {
        throw new DomainError('VALIDATION', 'sort must be one of: recent, title, version, apps.');
      }
      filters.sort = sort;
    }
    const pagination = parseOptionalPagination(rawFilters?.page, rawFilters?.limit);
    const cacheKey = cacheKeys.resumesList(userId, {
      archived: filters.archived ?? false,
      query: filters.query?.toLowerCase(),
      sort: filters.sort,
      page: pagination?.page,
      limit: pagination?.limit
    });
    const cacheOptions = {
      ttlSeconds: CACHE_TTLS.workspace,
      scopes: [cacheScopes.resumes(userId)]
    };
    if (pagination) {
      return getOrSetCache(this.cache, cacheKey, cacheOptions, () =>
        this.resumes.listPageByUser(userId, filters, pagination)
      );
    }
    return getOrSetCache(this.cache, cacheKey, cacheOptions, () =>
      this.resumes.listByUser(userId, filters)
    );
  }
}

export class SetResumeArchiveUseCase {
  constructor(
    private readonly resumes: ResumeRepository,
    private readonly cache?: CachePort
  ) {}

  async execute(userId: string, resumeId: string, rawArchived: unknown): Promise<ResumeDto> {
    if (typeof rawArchived !== 'boolean') {
      throw new DomainError('VALIDATION', 'archived must be a boolean.');
    }
    const updated = await this.resumes.setArchived(userId, resumeId, rawArchived);
    if (!updated) {
      throw new DomainError('NOT_FOUND', 'Resume not found.');
    }
    await invalidateCacheScopes(this.cache, [
      cacheScopes.resumes(userId),
      cacheScopes.jobs(userId)
    ]);
    return updated;
  }
}
