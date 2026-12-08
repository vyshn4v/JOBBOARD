export interface ResumeDto {
  id: string;
  title: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  driveFileId: string | null;
  driveUrl: string;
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
}

export interface CreateResumeInput {
  title: string;
  fileName?: string;
  mimeType?: string;
  fileSizeBytes?: number;
  driveFileId?: string;
  driveUrl?: string;
}
