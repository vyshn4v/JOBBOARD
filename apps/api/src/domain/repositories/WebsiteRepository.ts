import type { CompanyWebsiteDto, CreateWebsiteInput } from '@jobboard/shared';

export interface WebsiteRepository {
  listByUser(userId: string, companyId?: string): Promise<CompanyWebsiteDto[]>;
  createForCompany(userId: string, companyId: string, input: CreateWebsiteInput): Promise<CompanyWebsiteDto>;
  delete(userId: string, websiteId: string): Promise<boolean>;
}
