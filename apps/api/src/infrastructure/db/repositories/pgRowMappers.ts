import type { CompanyWebsiteDto, ResumeDto } from '@jobboard/shared';

export interface WebsiteRowLike {
  id: string;
  company_id?: string;
  companyId?: string;
  url: string;
  label: string;
  is_primary?: boolean;
  isPrimary?: boolean;
  created_at?: Date | string;
  createdAt?: Date | string;
}

export interface ResumeRowLike {
  id: string;
  title: string;
  version?: number;
  file_name?: string;
  fileName?: string;
  mime_type?: string;
  mimeType?: string;
  file_size_bytes?: number;
  fileSizeBytes?: number;
  drive_file_id?: string | null;
  driveFileId?: string | null;
  drive_url?: string;
  driveUrl?: string;
  application_count?: number;
  applicationCount?: number;
  archived_at?: Date | string | null;
  archivedAt?: Date | string | null;
  created_at?: Date | string;
  createdAt?: Date | string;
}

export function toIsoString(value: Date | string): string {
  if (value instanceof Date) {
    return value.toISOString();
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toISOString();
}

export function mapWebsiteRow(row: WebsiteRowLike): CompanyWebsiteDto {
  return {
    id: row.id,
    companyId: row.companyId ?? row.company_id ?? '',
    url: row.url,
    label: row.label,
    isPrimary: row.isPrimary ?? row.is_primary ?? false,
    createdAt: toIsoString(row.createdAt ?? row.created_at ?? new Date())
  };
}

export function mapResumeRow(row: ResumeRowLike): ResumeDto {
  const rawArchivedAt = row.archivedAt !== undefined ? row.archivedAt : (row.archived_at ?? null);
  return {
    id: row.id,
    title: row.title,
    version: Number(row.version ?? 1),
    fileName: row.fileName ?? row.file_name ?? '',
    mimeType: row.mimeType ?? row.mime_type ?? 'application/pdf',
    fileSizeBytes: Number(row.fileSizeBytes ?? row.file_size_bytes ?? 0),
    driveFileId: row.driveFileId !== undefined ? row.driveFileId : (row.drive_file_id ?? null),
    driveUrl: row.driveUrl ?? row.drive_url ?? '',
    applicationCount: Number(row.applicationCount ?? row.application_count ?? 0),
    archivedAt: rawArchivedAt ? toIsoString(rawArchivedAt) : null,
    createdAt: toIsoString(row.createdAt ?? row.created_at ?? new Date())
  };
}

export interface ComputedPagination {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  offset: number;
}

export function computePagination(
  total: number,
  requestedPage: number,
  limit: number
): ComputedPagination {
  const safeTotal = Math.max(0, Number.isFinite(total) ? Math.floor(total) : 0);
  const safeLimit = Math.max(1, Math.floor(limit));
  const totalPages = Math.max(1, Math.ceil(safeTotal / safeLimit));
  const page = Math.min(Math.max(1, Math.floor(requestedPage)), totalPages);
  return {
    total: safeTotal,
    page,
    limit: safeLimit,
    totalPages,
    offset: (page - 1) * safeLimit
  };
}
