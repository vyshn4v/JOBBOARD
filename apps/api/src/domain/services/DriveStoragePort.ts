export interface DriveFileMetadata {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  webViewLink: string;
}

export interface DriveResumableSessionParams {
  accessToken: string;
  folderId: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  origin: string;
}

export interface DriveStoragePort {
  ensureResumesFolder(accessToken: string, folderName: string): Promise<string>;
  createResumableUploadUrl(params: DriveResumableSessionParams): Promise<string>;
  getFileMetadata(accessToken: string, driveFileId: string): Promise<DriveFileMetadata>;
}
