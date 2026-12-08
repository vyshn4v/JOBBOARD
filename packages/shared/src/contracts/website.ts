export interface CompanyWebsiteDto {
  id: string;
  companyId: string;
  url: string;
  label: string;
  isPrimary: boolean;
  createdAt: string;
}

export interface CreateWebsiteInput {
  url: string;
  label?: string;
  isPrimary?: boolean;
}
