import type {
  CompanyDto,
  CreateCompanyInput,
  PaginatedResponseDto,
  PaginationParams,
  UpdateCompanyInput
} from '@jobboard/shared';

export type CompanySortOption = 'name' | 'recent' | 'apps' | 'cautious';

export interface CompanyListFilters {
  query?: string;
  archived?: boolean;
  cautious?: boolean;
  hasApplications?: boolean;
  sort?: CompanySortOption;
}

export interface CompanyRepository {
  listByUser(userId: string, filters?: CompanyListFilters): Promise<CompanyDto[]>;
  listPageByUser(
    userId: string,
    filters: CompanyListFilters,
    pagination: PaginationParams
  ): Promise<PaginatedResponseDto<CompanyDto>>;
  findById(userId: string, companyId: string): Promise<CompanyDto | null>;
  create(userId: string, input: CreateCompanyInput): Promise<CompanyDto>;
  update(userId: string, companyId: string, input: UpdateCompanyInput): Promise<CompanyDto | null>;
  setArchived(userId: string, companyId: string, archived: boolean): Promise<CompanyDto | null>;
}
