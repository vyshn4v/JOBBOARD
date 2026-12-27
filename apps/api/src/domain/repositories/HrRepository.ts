import type {
  CreateHrContactInput,
  HrContactDto,
  PaginatedResponseDto,
  PaginationParams,
  UpdateHrContactInput
} from '@jobboard/shared';

export interface HrListFilters {
  companyId?: string;
  query?: string;
  archived?: boolean;
}

export interface HrRepository {
  listByUser(userId: string, filters?: HrListFilters): Promise<HrContactDto[]>;
  listPageByUser(
    userId: string,
    filters: HrListFilters,
    pagination: PaginationParams
  ): Promise<PaginatedResponseDto<HrContactDto>>;
  findById(userId: string, hrId: string): Promise<HrContactDto | null>;
  create(userId: string, input: CreateHrContactInput): Promise<HrContactDto>;
  update(userId: string, hrId: string, input: UpdateHrContactInput): Promise<HrContactDto | null>;
  setArchived(userId: string, hrId: string, archived: boolean): Promise<HrContactDto | null>;
}
