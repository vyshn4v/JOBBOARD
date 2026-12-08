export interface ResumeDto {
  id: string;
  title: string;
  version: number;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  driveFileId: string | null;
  driveUrl: string;
  applicationCount: number;
  archivedAt: string | null;
  createdAt: string;
}

export interface CreateDriveUploadSessionInput {
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
}

export interface DriveUploadSessionDto {
  uploadUrl: string;
  folderId: string;
  fileName: string;
  version: number;
}

export interface CreateResumeInput {
  title: string;
  version?: number;
  fileName?: string;
  mimeType?: string;
  fileSizeBytes?: number;
  driveFileId?: string;
  driveUrl?: string;
}

export interface UpdateResumeArchiveInput {
  archived: boolean;
}
