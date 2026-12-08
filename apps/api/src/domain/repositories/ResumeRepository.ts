import type { CreateResumeInput, ResumeDto } from '@jobboard/shared';

export interface ResumeRepository {
  listByUser(userId: string): Promise<ResumeDto[]>;
  findById(userId: string, resumeId: string): Promise<ResumeDto | null>;
  create(userId: string, input: Required<Pick<CreateResumeInput, 'title' | 'fileName' | 'mimeType' | 'fileSizeBytes' | 'driveUrl'>> & { driveFileId: string | null }): Promise<ResumeDto>;
}
