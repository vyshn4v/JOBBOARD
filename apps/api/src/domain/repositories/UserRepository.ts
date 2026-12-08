import type { User } from '../entities/User.js';

export interface UpsertUserParams {
  email: string;
  fullName: string | null;
  avatarUrl: string | null;
}

export interface UserRepository {
  findById(userId: string): Promise<User | null>;
  findByEmail(email: string): Promise<User | null>;
  upsertByEmail(params: UpsertUserParams): Promise<User>;
  updateDriveFolderId(userId: string, driveFolderId: string): Promise<void>;
}
