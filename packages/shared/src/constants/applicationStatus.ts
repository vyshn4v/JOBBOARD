export const APPLICATION_STATUSES = [
  'SAVED',
  'APPLIED',
  'SCREENING',
  'TAKE_HOME_ASSIGNMENT',
  'INTERVIEW',
  'HOLD',
  'OFFER',
  'REJECTED',
  'WITHDRAWN'
] as const;

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const WORK_MODES = ['Remote', 'Hybrid', 'On-site'] as const;

export type WorkMode = (typeof WORK_MODES)[number];

export const WEBSITE_LABELS = ['main', 'careers', 'linkedin', 'other'] as const;

export type WebsiteLabel = (typeof WEBSITE_LABELS)[number];

export const ALLOWED_RESUME_MIME_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
] as const;

export const MAX_RESUME_FILE_SIZE_BYTES = 10 * 1024 * 1024;

export function isApplicationStatus(value: string): value is ApplicationStatus {
  return (APPLICATION_STATUSES as readonly string[]).includes(value);
}
