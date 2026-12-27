import type { UsefulLinkDto, UsefulLinkReadFilter, UsefulLinkSort } from '@jobboard/shared';

export interface UsefulLinkListFilters {
  query?: string | undefined;
  readStatus?: UsefulLinkReadFilter | undefined;
  sort?: UsefulLinkSort | undefined;
  page: number;
  limit: number;
}

export interface UsefulLinkListData {
  items: UsefulLinkDto[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CreateUsefulLinkParams {
  title: string;
  url: string;
  parentId: string | null;
}

export interface UpdateUsefulLinkParams {
  title?: string | undefined;
  url?: string | undefined;
  isRead?: boolean | undefined;
}

export interface UsefulLinkRepository {
  listByUser(userId: string, filters: UsefulLinkListFilters): Promise<UsefulLinkListData>;
  create(userId: string, params: CreateUsefulLinkParams): Promise<UsefulLinkDto>;
  update(
    userId: string,
    linkId: string,
    params: UpdateUsefulLinkParams
  ): Promise<UsefulLinkDto | null>;
  delete(userId: string, linkId: string): Promise<boolean>;
}
