import type { CompanyWebsiteDto } from './website.js';

export interface CompanyDto {
  id: string;
  name: string;
  industry: string | null;
  location: string | null;
  notes: string | null;
  websites: CompanyWebsiteDto[];
  hrCount: number;
  applicationCount: number;
  cautiousApplicationCount: number;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateCompanyInput {
  name: string;
  industry?: string | null;
  location?: string | null;
  notes?: string | null;
  websiteUrl?: string | null;
  websiteLabel?: string;
}

export interface UpdateCompanyInput {
  name?: string;
  industry?: string | null;
  location?: string | null;
  notes?: string | null;
}

export interface UpdateCompanyArchiveInput {
  archived: boolean;
}
