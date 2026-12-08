export interface Resume {
  id: string;
  userId: string;
  title: string;
  version: number;
  baseFileName: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  driveFileId: string | null;
  driveUrl: string;
  archivedAt: Date | null;
  createdAt: Date;
}
