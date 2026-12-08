export interface Resume {
  id: string;
  userId: string;
  title: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  driveFileId: string | null;
  driveUrl: string;
  createdAt: Date;
}
