export * from '@jobboard/shared';

export type AppRoute =
  | { view: 'login' }
  | { view: 'applications' }
  | { view: 'drafts' }
  | { view: 'draftDetails'; jobId: string }
  | { view: 'draftEdit'; jobId: string }
  | { view: 'archive' }
  | { view: 'log' }
  | { view: 'details'; jobId: string }
  | { view: 'companies' }
  | { view: 'companyDetails'; companyId: string }
  | { view: 'hrs' }
  | { view: 'hrDetails'; hrId: string }
  | { view: 'resumes' }
  | { view: 'leetcode'; tab: 'dashboard' | 'board' | 'search' }
  | { view: 'usefulLinks' }
  | { view: 'hackerNews' };

export interface DriveFolderStatus {
  folderId: string | null;
  folderUrl: string | null;
  source: 'env' | 'user' | 'created' | 'unset';
}
