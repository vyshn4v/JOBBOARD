export type UsefulLinkSort = 'recent' | 'oldest' | 'title';

export interface UsefulLinkDto {
  id: string;
  parentId: string | null;
  title: string;
  url: string;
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
}

export interface UsefulLinkListResponseDto {
  items: UsefulLinkDto[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
