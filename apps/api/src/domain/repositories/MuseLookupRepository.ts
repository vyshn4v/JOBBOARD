import type { MuseLookupResultDto } from '@jobboard/shared';

export interface MuseLookupFilters {
  query?: string;
  companyName?: string;
  websiteHost?: string;
  hrName?: string;
  hrEmail?: string;
  hrPhone?: string;
  jobTitle?: string;
  jobUrl?: string;
  externalRef?: string;
  limit: number;
}

export interface MuseLookupRepository {
  lookup(userId: string, filters: MuseLookupFilters): Promise<MuseLookupResultDto>;
}
