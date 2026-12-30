import type { ApplicationStatus } from '../constants/applicationStatus.js';

export interface HrCompanyLinkDto {
  id: string;
  name: string;
  applicationCount: number;
  cautiousApplicationCount: number;
}

export interface HrLinkedApplicationDto {
  id: string;
  jobTitle: string;
  companyId: string;
  companyName: string;
  status: ApplicationStatus;
  appliedAt: string;
  cautionedAt: string | null;
  cautionReason: string | null;
  archivedAt: string | null;
}

export interface HrContactDto {
  id: string;
  companyId: string | null;
  companyName: string | null;
  fullName: string;
  email: string | null;
  emails?: string[];
  phone: string | null;
  phones?: string[];
  linkedinUrl: string | null;
  roleTitle: string | null;
  notes: string | null;
  applicationCount: number;
  cautiousApplicationCount: number;
  linkedCompanies?: HrCompanyLinkDto[];
  linkedApplications?: HrLinkedApplicationDto[];
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateHrContactInput {
  companyId?: string | null;
  fullName: string;
  email?: string | null;
  emails?: string[];
  phone?: string | null;
  phones?: string[];
  linkedinUrl?: string | null;
  roleTitle?: string | null;
  notes?: string | null;
}

export interface UpdateHrContactInput {
  companyId?: string | null;
  fullName?: string;
  email?: string | null;
  emails?: string[];
  phone?: string | null;
  phones?: string[];
  linkedinUrl?: string | null;
  roleTitle?: string | null;
  notes?: string | null;
}

export interface UpdateHrArchiveInput {
  archived: boolean;
}
