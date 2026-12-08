import { DomainError } from '../../domain/errors/DomainError.js';
import type {
  DriveFileMetadata,
  DriveResumableSessionParams,
  DriveStoragePort
} from '../../domain/services/DriveStoragePort.js';

const DRIVE_FILES_ENDPOINT = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_ENDPOINT = 'https://www.googleapis.com/upload/drive/v3/files';
const FOLDER_MIME_TYPE = 'application/vnd.google-apps.folder';

interface DriveFileJson {
  id?: unknown;
  name?: unknown;
  mimeType?: unknown;
  size?: unknown;
  webViewLink?: unknown;
}

interface DriveListJson {
  files?: DriveFileJson[];
}

interface DriveApiErrorPayload {
  error?: {
    message?: unknown;
    errors?: Array<{
      reason?: unknown;
      message?: unknown;
    }>;
  };
}

function escapeDriveQueryValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

async function throwDriveHttpError(
  response: Response,
  fallbackMessage: string
): Promise<never> {
  const payload = (await response.json().catch(() => null)) as DriveApiErrorPayload | null;
  const reason =
    typeof payload?.error?.errors?.[0]?.reason === 'string'
      ? payload.error.errors[0].reason
      : '';
  const detail =
    typeof payload?.error?.message === 'string' && payload.error.message.trim().length > 0
      ? payload.error.message.trim()
      : '';

  if (response.status === 401 || reason === 'authError') {
    throw new DomainError('UNAUTHORIZED', 'Google Drive authorization expired. Please sign in again.');
  }
  if (response.status === 403) {
    if (
      reason === 'insufficientPermissions' ||
      detail.toLowerCase().includes('insufficient authentication scopes')
    ) {
      throw new DomainError(
        'UNAUTHORIZED',
        'Google Drive permission is missing from this session. Re-authorize Google Drive access to upload resumes.'
      );
    }
    if (reason === 'accessNotConfigured') {
      throw new DomainError(
        'EXTERNAL_SERVICE',
        'Google Drive API is not enabled in your Google Cloud project. Enable Google Drive API in Google Cloud Console.'
      );
    }
    throw new DomainError(
      'EXTERNAL_SERVICE',
      detail ? `Google Drive denied access: ${detail}` : 'Google Drive denied access to this file or folder.'
    );
  }
  if (response.status === 404) {
    throw new DomainError(
      'NOT_FOUND',
      detail
        ? `Google Drive folder or file not found: ${detail}`
        : 'Requested Google Drive file or folder was not found.'
    );
  }
  throw new DomainError('EXTERNAL_SERVICE', detail || fallbackMessage);
}

export class GoogleDriveClient implements DriveStoragePort {
  constructor(private readonly fetchFn: typeof fetch = globalThis.fetch) {}

  async ensureResumesFolder(accessToken: string, folderName: string): Promise<string> {
    const escapedName = escapeDriveQueryValue(folderName);
    const query = `name = '${escapedName}' and mimeType = '${FOLDER_MIME_TYPE}' and trashed = false`;
    const searchUrl = `${DRIVE_FILES_ENDPOINT}?q=${encodeURIComponent(query)}&fields=files(id,name)&spaces=drive&pageSize=1&supportsAllDrives=true&includeItemsFromAllDrives=true`;

    const searchRes = await this.fetchFn(searchUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    });

    if (!searchRes.ok) {
      await throwDriveHttpError(searchRes, 'Failed to query Google Drive folders.');
    }

    const searchData = (await searchRes.json().catch(() => null)) as DriveListJson | null;
    const existingId = searchData?.files?.[0]?.id;
    if (typeof existingId === 'string' && existingId.length > 0) {
      return existingId;
    }

    const createRes = await this.fetchFn(`${DRIVE_FILES_ENDPOINT}?fields=id`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=utf-8'
      },
      body: JSON.stringify({
        name: folderName,
        mimeType: FOLDER_MIME_TYPE
      })
    });

    if (!createRes.ok) {
      await throwDriveHttpError(createRes, 'Failed to create Google Drive resumes folder.');
    }

    const createdData = (await createRes.json().catch(() => null)) as DriveFileJson | null;
    if (!createdData || typeof createdData.id !== 'string' || createdData.id.length === 0) {
      throw new DomainError('EXTERNAL_SERVICE', 'Google Drive did not return a folder ID.');
    }

    return createdData.id;
  }

  async createResumableUploadUrl(params: DriveResumableSessionParams): Promise<string> {
    const uploadSessionUrl =
      `${DRIVE_UPLOAD_ENDPOINT}?uploadType=resumable&supportsAllDrives=true&fields=id,name,webViewLink,mimeType,size`;

    const response = await this.fetchFn(uploadSessionUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': 'application/json; charset=utf-8',
        Origin: params.origin,
        'X-Upload-Content-Type': params.mimeType,
        'X-Upload-Content-Length': String(params.fileSizeBytes)
      },
      body: JSON.stringify({
        name: params.fileName,
        parents: [params.folderId],
        mimeType: params.mimeType
      })
    });

    if (!response.ok) {
      await throwDriveHttpError(response, 'Failed to initiate Google Drive resumable upload session.');
    }

    const location = response.headers.get('location');
    if (!location || location.trim().length === 0) {
      throw new DomainError('EXTERNAL_SERVICE', 'Google Drive did not return a resumable upload URL.');
    }

    return location;
  }

  async getFileMetadata(accessToken: string, driveFileId: string): Promise<DriveFileMetadata> {
    const encodedId = encodeURIComponent(driveFileId.trim());
    const metadataUrl = `${DRIVE_FILES_ENDPOINT}/${encodedId}?supportsAllDrives=true&fields=id,name,webViewLink,mimeType,size`;

    const response = await this.fetchFn(metadataUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    });

    if (!response.ok) {
      await throwDriveHttpError(response, 'Failed to verify uploaded file in Google Drive.');
    }

    const payload = (await response.json().catch(() => null)) as DriveFileJson | null;
    if (!payload || typeof payload.id !== 'string' || payload.id.length === 0) {
      throw new DomainError('EXTERNAL_SERVICE', 'Invalid file metadata returned by Google Drive.');
    }

    const sizeParsed = Number.parseInt(String(payload.size ?? '0'), 10);
    const webViewLink =
      typeof payload.webViewLink === 'string' && payload.webViewLink.length > 0
        ? payload.webViewLink
        : `https://drive.google.com/file/d/${payload.id}/view`;

    return {
      id: payload.id,
      name: typeof payload.name === 'string' && payload.name.length > 0 ? payload.name : 'resume',
      mimeType:
        typeof payload.mimeType === 'string' && payload.mimeType.length > 0
          ? payload.mimeType
          : 'application/pdf',
      sizeBytes: Number.isFinite(sizeParsed) && sizeParsed >= 0 ? sizeParsed : 0,
      webViewLink
    };
  }
}
