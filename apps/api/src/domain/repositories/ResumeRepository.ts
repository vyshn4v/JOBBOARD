import type { PaginatedResponseDto, PaginationParams, ResumeDto } from '@jobboard/shared';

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

export type ResumeSort = 'recent' | 'title' | 'version' | 'apps';

export interface ResumeListFilters {
  query?: string;
  archived?: boolean;
  sort?: ResumeSort;
}

export interface ResumeRepository {
  listByUser(userId: string, filters?: ResumeListFilters): Promise<ResumeDto[]>;
  listPageByUser(
    userId: string,
    filters: ResumeListFilters,
    pagination: PaginationParams
  ): Promise<PaginatedResponseDto<ResumeDto>>;
  findById(userId: string, resumeId: string): Promise<ResumeDto | null>;
  getMaxVersionByBaseFileName(userId: string, baseFileName: string): Promise<number>;
  create(userId: string, input: CreateResumeRecordInput): Promise<ResumeDto>;
  setArchived(userId: string, resumeId: string, archived: boolean): Promise<ResumeDto | null>;
}
