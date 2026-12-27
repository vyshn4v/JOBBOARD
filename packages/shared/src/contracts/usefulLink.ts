export type UsefulLinkSort = 'recent' | 'oldest' | 'title';
export type UsefulLinkReadFilter = 'ALL' | 'UNREAD' | 'READ';

export interface UsefulLinkDto {
  id: string;
  parentId: string | null;
  title: string;
  url: string;
  readAt: string | null;
  isRead: boolean;
  createdAt: string;
  updatedAt: string;
  subLinks: UsefulLinkDto[];
}

export interface CreateUsefulLinkInput {
  title: string;
  url: string;
  parentId?: string | null | undefined;
}

export interface UpdateUsefulLinkInput {
  title?: string | undefined;
  url?: string | undefined;
  isRead?: boolean | undefined;
}

export interface UsefulLinkListResponseDto {
  items: UsefulLinkDto[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
