import type {
  ApplicationStatus,
  CautiousApplicationMatchDto,
  CreateJobApplicationInput,
  JobApplicationDetailDto,
  JobApplicationListItemDto,
  PaginatedResponseDto,
  PaginationParams,
  UpdateJobApplicationInput
} from '@jobboard/shared';

export interface JobApplicationFilters {
  status?: ApplicationStatus;
  companyId?: string;
  query?: string;
  sort?: 'recent' | 'company' | 'status';
  archived?: boolean;
  cautious?: boolean;
}

export interface CautionLookupParams {
  companyId?: string;
  companyName?: string;
  hrIds?: string[];
}

export interface JobApplicationRepository {
  listByUser(userId: string, filters?: JobApplicationFilters): Promise<JobApplicationListItemDto[]>;
  listPageByUser(
    userId: string,
    filters: JobApplicationFilters,
    pagination: PaginationParams
  ): Promise<PaginatedResponseDto<JobApplicationListItemDto>>;
  findDetailById(userId: string, jobId: string): Promise<JobApplicationDetailDto | null>;
  findCautiousMatches(
    userId: string,
    params: CautionLookupParams
  ): Promise<CautiousApplicationMatchDto[]>;
  createAtomic(userId: string, input: CreateJobApplicationInput): Promise<JobApplicationDetailDto>;
  updateStatus(userId: string, jobId: string, nextStatus: ApplicationStatus): Promise<JobApplicationDetailDto | null>;
  addNote(userId: string, jobId: string, content: string): Promise<JobApplicationDetailDto | null>;
  update(userId: string, jobId: string, input: UpdateJobApplicationInput): Promise<JobApplicationDetailDto | null>;
  setCaution(
    userId: string,
    jobId: string,
    cautious: boolean,
    reason: string | null
  ): Promise<JobApplicationDetailDto | null>;
  setArchived(userId: string, jobId: string, archived: boolean): Promise<JobApplicationDetailDto | null>;
}
