export interface HrContact {
  id: string;
  userId: string;
  companyId: string | null;
  fullName: string;
  email: string | null;
  emails?: string[];
  phone: string | null;
  phones?: string[];
  linkedinUrl: string | null;
  roleTitle: string | null;
  notes: string | null;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
