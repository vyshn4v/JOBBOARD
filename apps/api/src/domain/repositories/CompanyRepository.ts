import type { CompanyDto, CreateCompanyInput, UpdateCompanyInput } from '@jobboard/shared';

export interface CompanyRepository {
  listByUser(
    userId: string,
    filters?: { query?: string; archived?: boolean }
  ): Promise<CompanyDto[]>;
  findById(userId: string, companyId: string): Promise<CompanyDto | null>;
  create(userId: string, input: CreateCompanyInput): Promise<CompanyDto>;
  update(userId: string, companyId: string, input: UpdateCompanyInput): Promise<CompanyDto | null>;
  setArchived(userId: string, companyId: string, archived: boolean): Promise<CompanyDto | null>;
}
