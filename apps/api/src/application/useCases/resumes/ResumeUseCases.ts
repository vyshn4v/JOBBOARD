import type { CreateResumeInput, ResumeDto } from '@jobboard/shared';
import { DomainError } from '../../../domain/errors/DomainError.js';
import type { ResumeRepository } from '../../../domain/repositories/ResumeRepository.js';
import type { DriveStoragePort } from '../../../domain/services/DriveStoragePort.js';
import {
  normalizeOptionalText,
  normalizeRequiredHttpUrl,
  normalizeRequiredText
} from '../../validation/inputValidators.js';
import type { ResolveGoogleAccessTokenUseCase } from '../auth/ResolveGoogleAccessTokenUseCase.js';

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
    private readonly resolveAccessToken: ResolveGoogleAccessTokenUseCase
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

      return this.resumes.create(userId, {
        title,
        fileName: normalizeOptionalText(input.fileName) ?? metadata.name,
        mimeType: normalizeOptionalText(input.mimeType) ?? metadata.mimeType,
        fileSizeBytes: metadata.sizeBytes > 0 ? metadata.sizeBytes : fallbackSize,
        driveFileId: metadata.id,
        driveUrl: metadata.webViewLink
      });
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

    return this.resumes.create(userId, {
      title,
      fileName: normalizeOptionalText(input.fileName) ?? title,
      mimeType: normalizeOptionalText(input.mimeType) ?? 'application/pdf',
      fileSizeBytes,
      driveFileId: extractDriveFileIdFromUrl(driveUrl),
      driveUrl
    });
  }
}

export class ListResumesUseCase {
  constructor(private readonly resumes: ResumeRepository) {}

  async execute(userId: string): Promise<ResumeDto[]> {
    return this.resumes.listByUser(userId);
  }
}
