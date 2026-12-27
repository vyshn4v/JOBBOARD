import type { ApplicationStatus } from '../constants/applicationStatus.js';
import type { CompanyWebsiteDto } from './website.js';
import type { CreateCompanyInput } from './company.js';
import type { CreateHrContactInput, HrContactDto } from './hr.js';
import type { CreateResumeInput, ResumeDto } from './resume.js';

export interface StatusHistoryEntryDto {
  id: string;
  fromStatus: ApplicationStatus | null;
  toStatus: ApplicationStatus;
  changedAt: string;
}

export interface JobApplicationNoteDto {
  id: string;
  content: string;
  createdAt: string;
}

export interface JobApplicationListItemDto {
  id: string;
  jobTitle: string;
  jobUrl: string | null;
  status: ApplicationStatus;
  appliedAt: string;
  workMode: string | null;
  salaryRange: string | null;
  location: string | null;
  notes?: string | null;
  companyId: string;
  companyName: string;
  websiteId: string | null;
  websiteUrl: string | null;
  hrContacts: Pick<HrContactDto, 'id' | 'fullName' | 'roleTitle' | 'email'>[];
  resumeId: string | null;
  resumeTitle: string | null;
  resumeVersion?: number | null;
  resumeDriveUrl: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface JobApplicationDetailDto {
  id: string;
  jobTitle: string;
  jobUrl: string | null;
  status: ApplicationStatus;
  appliedAt: string;
  workMode: string | null;
  salaryRange: string | null;
  location: string | null;
  notes: string | null;
  company: {
    id: string;
    name: string;
    industry: string | null;
    location: string | null;
    notes: string | null;
    websites: CompanyWebsiteDto[];
  };
  selectedWebsite: CompanyWebsiteDto | null;
  hrContacts: HrContactDto[];
  resume: ResumeDto | null;
  statusHistory: StatusHistoryEntryDto[];
  noteEntries?: JobApplicationNoteDto[];
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateJobApplicationInput {
  jobTitle: string;
  jobUrl?: string | null;
  status?: ApplicationStatus;
  appliedAt?: string;
  salaryRange?: string | null;
  workMode?: string | null;
  location?: string | null;
  notes?: string | null;
  companyId?: string;
  newCompany?: CreateCompanyInput;
  websiteId?: string | null;
  newWebsiteUrl?: string | null;
  hrContactIds?: string[];
  newHrContacts?: Omit<CreateHrContactInput, 'companyId'>[];
  resumeId?: string | null;
  newResume?: CreateResumeInput;
}

export interface UpdateJobStatusInput {
  status: ApplicationStatus;
}

export interface AddJobApplicationNoteInput {
  content: string;
}

export interface UpdateJobArchiveInput {
  archived: boolean;
}

export interface UpdateJobApplicationInput {
  jobTitle?: string;
  jobUrl?: string | null;
  appliedAt?: string;
  salaryRange?: string | null;
  workMode?: string | null;
  location?: string | null;
  notes?: string | null;
  websiteId?: string | null;
  hrContactIds?: string[];
  resumeId?: string | null;
}
