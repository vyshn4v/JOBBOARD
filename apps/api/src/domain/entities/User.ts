export interface User {
  id: string;
  email: string;
  fullName: string | null;
  avatarUrl: string | null;
  driveFolderId: string | null;
  createdAt: Date;
  updatedAt: Date;
}
