export interface Company {
  id: string;
  userId: string;
  name: string;
  industry: string | null;
  location: string | null;
  notes: string | null;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
