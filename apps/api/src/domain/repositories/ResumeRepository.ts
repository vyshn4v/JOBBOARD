import type { ResumeDto } from '@jobboard/shared';

export interface CreateResumeRecordInput {
  title: string;
  version: number;
  baseFileName: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  driveFileId: string | null;
  driveUrl: string;
}

export interface ResumeListFilters {
  query?: string;
  archived?: boolean;
}

export interface ResumeRepository {
  listByUser(userId: string, filters?: ResumeListFilters): Promise<ResumeDto[]>;
  findById(userId: string, resumeId: string): Promise<ResumeDto | null>;
  getMaxVersionByBaseFileName(userId: string, baseFileName: string): Promise<number>;
  create(userId: string, input: CreateResumeRecordInput): Promise<ResumeDto>;
  setArchived(userId: string, resumeId: string, archived: boolean): Promise<ResumeDto | null>;
}
