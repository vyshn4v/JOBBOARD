export interface HrContactDto {
  id: string;
  companyId: string | null;
  companyName: string | null;
  fullName: string;
  email: string | null;
  phone: string | null;
  linkedinUrl: string | null;
  roleTitle: string | null;
  notes: string | null;
  applicationCount: number;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateHrContactInput {
  companyId?: string | null;
  fullName: string;
  email?: string | null;
  phone?: string | null;
  linkedinUrl?: string | null;
  roleTitle?: string | null;
  notes?: string | null;
}

export interface UpdateHrArchiveInput {
  archived: boolean;
}

export interface UpdateHrContactInput {
  companyId?: string | null;
  fullName?: string;
  email?: string | null;
  phone?: string | null;
  linkedinUrl?: string | null;
  roleTitle?: string | null;
  notes?: string | null;
}

export interface UpdateHrArchiveInput {
  archived: boolean;
}
