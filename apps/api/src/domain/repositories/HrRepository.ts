import type { CreateHrContactInput, HrContactDto, UpdateHrContactInput } from '@jobboard/shared';

export interface HrRepository {
  listByUser(
    userId: string,
    filters?: { companyId?: string; query?: string; archived?: boolean }
  ): Promise<HrContactDto[]>;
  findById(userId: string, hrId: string): Promise<HrContactDto | null>;
  create(userId: string, input: CreateHrContactInput): Promise<HrContactDto>;
  update(userId: string, hrId: string, input: UpdateHrContactInput): Promise<HrContactDto | null>;
  setArchived(userId: string, hrId: string, archived: boolean): Promise<HrContactDto | null>;
}
