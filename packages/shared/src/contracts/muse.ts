import type {
  ApplicationStatus,
  WebsiteLabel,
  WorkMode
} from '../constants/applicationStatus.js';
import type { HrCompanyLinkDto } from './hr.js';
import type {
  CautiousApplicationMatchDto,
  JobApplicationSource
} from './jobApplication.js';
import type { CompanyWebsiteDto } from './website.js';

export interface MuseLookupQuery {
  q?: string;
  companyName?: string;
  websiteUrl?: string;
  hrName?: string;
  hrEmail?: string;
  hrPhone?: string;
  jobTitle?: string;
  jobUrl?: string;
  externalRef?: string;
  limit?: number;
}

export interface MuseLookupCompanyMatchDto {
  id: string;
  name: string;
  industry: string | null;
  location: string | null;
  notes: string | null;
  websites: CompanyWebsiteDto[];
  hrCount: number;
  applicationCount: number;
  cautiousApplicationCount: number;
  exactMatch: boolean;
}

export interface MuseLookupHrMatchDto {
  id: string;
  companyId: string | null;
  companyName: string | null;
  fullName: string;
  email: string | null;
  emails: string[];
  phone: string | null;
  phones: string[];
  linkedinUrl: string | null;
  roleTitle: string | null;
  applicationCount: number;
  cautiousApplicationCount: number;
  linkedCompanies: HrCompanyLinkDto[];
  exactMatch: boolean;
}

export interface MuseLookupResumeDto {
  id: string;
  title: string;
  version: number;
  fileName: string;
  driveUrl: string;
  createdAt: string;
}

export interface MuseLookupJobMatchDto {
  id: string;
  jobTitle: string;
  jobUrl: string | null;
  externalRef: string | null;
  companyId: string;
  companyName: string;
  status: ApplicationStatus;
  appliedAt: string;
  archivedAt: string | null;
  matchedBy: string[];
}

export interface MuseLookupDraftMatchDto {
  id: string;
  jobTitle: string;
  jobUrl: string | null;
  externalRef: string | null;
  companyId: string;
  companyName: string;
  status: ApplicationStatus;
  hasResume: boolean;
  source: JobApplicationSource;
  updatedAt: string;
  matchedBy: string[];
}

export interface MuseLookupLocationEndpointsDto {
  match: string;
  countries: string;
  states: string;
  cities: string;
}

export interface MuseLookupSchemaHintsDto {
  statuses: readonly ApplicationStatus[];
  workModes: readonly WorkMode[];
  websiteLabels: readonly WebsiteLabel[];
  defaultDraftStatus: ApplicationStatus;
  companyRule: string;
  locationFormat: string;
  companyLocationMeaning: string;
  jobLocationMeaning: string;
  locationEndpoints: MuseLookupLocationEndpointsDto;
}

export interface MuseLookupResultDto {
  companies: MuseLookupCompanyMatchDto[];
  hrContacts: MuseLookupHrMatchDto[];
  resumes: MuseLookupResumeDto[];
  existingJobs: MuseLookupJobMatchDto[];
  existingDrafts: MuseLookupDraftMatchDto[];
  cautiousMatches: CautiousApplicationMatchDto[];
  schemaHints: MuseLookupSchemaHintsDto;
}

export interface MuseLocationMatchDto {
  city: string | null;
  state: string | null;
  stateIso2: string | null;
  country: string | null;
  countryIso2: string | null;
  formatted: string;
  exactMatch: boolean;
}

export interface MuseLocationMatchResultDto {
  query: {
    q: string | null;
    city: string | null;
    state: string | null;
    country: string | null;
  };
  matches: MuseLocationMatchDto[];
  needsCountry: boolean;
  needsState: boolean;
  countryOptions?: Array<{ name: string; iso2: string }>;
  stateOptions?: Array<{ name: string; iso2: string }>;
  hint: string | null;
}
