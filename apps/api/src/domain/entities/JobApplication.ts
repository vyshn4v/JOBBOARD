import type { ApplicationStatus, JobApplicationSource } from '@jobboard/shared';

export interface JobApplication {
  id: string;
  userId: string;
  companyId: string;
  websiteId: string | null;
  resumeId: string | null;
  jobTitle: string;
  jobUrl: string | null;
  status: ApplicationStatus;
  appliedAt: string;
  salaryRange: string | null;
  workMode: string | null;
  location: string | null;
  notes: string | null;
  cautionedAt: Date | null;
  cautionReason: string | null;
  isDraft: boolean;
  source: JobApplicationSource;
  externalRef: string | null;
  promotedAt: Date | null;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
