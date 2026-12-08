import {
  ALLOWED_RESUME_MIME_TYPES,
  MAX_RESUME_FILE_SIZE_BYTES,
  type CreateDriveUploadSessionInput,
  type DriveUploadSessionDto
} from '@jobboard/shared';
import { DomainError } from '../../../domain/errors/DomainError.js';
import type { DriveStoragePort } from '../../../domain/services/DriveStoragePort.js';
import { normalizeRequiredText } from '../../validation/inputValidators.js';
import type { ResolveGoogleAccessTokenUseCase } from '../auth/ResolveGoogleAccessTokenUseCase.js';
import type { EnsureDriveFolderUseCase } from './EnsureDriveFolderUseCase.js';

export class CreateResumeUploadSessionUseCase {
  constructor(
    private readonly ensureDriveFolder: EnsureDriveFolderUseCase,
    private readonly resolveAccessToken: ResolveGoogleAccessTokenUseCase,
    private readonly driveStorage: DriveStoragePort
  ) {}

  async execute(
    userId: string,
    sessionId: string,
    origin: string,
    input: CreateDriveUploadSessionInput
  ): Promise<DriveUploadSessionDto> {
    const rawFileName = normalizeRequiredText(input.fileName, 'fileName');
    const cleanFileName = rawFileName.replace(/[/\\]/g, '').trim();
    if (cleanFileName.length === 0) {
      throw new DomainError('VALIDATION', 'fileName is required.');
    }

    const mimeType = normalizeRequiredText(input.mimeType, 'mimeType');
    if (!(ALLOWED_RESUME_MIME_TYPES as readonly string[]).includes(mimeType)) {
      throw new DomainError(
        'VALIDATION',
        'Unsupported file type. Upload a PDF, DOC, or DOCX resume.'
      );
    }

    if (
      typeof input.fileSizeBytes !== 'number' ||
      !Number.isInteger(input.fileSizeBytes) ||
      input.fileSizeBytes <= 0 ||
      input.fileSizeBytes > MAX_RESUME_FILE_SIZE_BYTES
    ) {
      throw new DomainError(
        'VALIDATION',
        'Resume file size must be between 1 byte and 10 MB.'
      );
    }

    const folderInfo = await this.ensureDriveFolder.ensure(userId, sessionId);
    if (!folderInfo.folderId) {
      throw new DomainError('EXTERNAL_SERVICE', 'Unable to resolve Google Drive folder.');
    }

    const accessToken = await this.resolveAccessToken.execute(sessionId);
    const uploadUrl = await this.driveStorage.createResumableUploadUrl({
      accessToken,
      folderId: folderInfo.folderId,
      fileName: cleanFileName,
      mimeType,
      fileSizeBytes: input.fileSizeBytes,
      origin
    });

    return {
      uploadUrl,
      folderId: folderInfo.folderId
    };
  }
}
