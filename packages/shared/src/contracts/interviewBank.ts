export const INTERVIEW_DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD'] as const;
export type InterviewDifficulty = (typeof INTERVIEW_DIFFICULTIES)[number];

export const INTERVIEW_TAG_MATCH_MODES = ['any', 'all'] as const;
export type InterviewTagMatchMode = (typeof INTERVIEW_TAG_MATCH_MODES)[number];

export const INTERVIEW_BANK_SORTS = ['recent', 'oldest', 'title', 'solved'] as const;
export type InterviewBankSort = (typeof INTERVIEW_BANK_SORTS)[number];

export const INTERVIEW_SOLUTION_FILTERS = ['ALL', 'HAS_SOLUTION', 'NEEDS_SOLUTION'] as const;
export type InterviewSolutionFilter = (typeof INTERVIEW_SOLUTION_FILTERS)[number];

export type InterviewAiProvider = 'openrouter' | 'unconfigured';

export interface InterviewTagDto {
  slug: string;
  label: string;
}

export interface InterviewTagOptionDto {
  slug: string;
  label: string;
  questionCount: number;
}

export interface InterviewAiStatusDto {
  available: boolean;
  provider: InterviewAiProvider;
  model: string | null;
  availableModels: string[];
  message: string;
}

export interface InterviewQuestionDto {
  id: string;
  title: string;
  promptDetails: string | null;
  difficulty: InterviewDifficulty | null;
  tags: InterviewTagDto[];
  solutionMarkdown: string | null;
  solutionProvider: string | null;
  solutionModel: string | null;
  solutionGeneratedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface InterviewQuestionListResponseDto {
  items: InterviewQuestionDto[];
  totalCount: number;
  solvedCount: number;
  tags: InterviewTagOptionDto[];
}

export interface CreateInterviewQuestionInput {
  title: string;
  promptDetails?: string | null | undefined;
  difficulty?: InterviewDifficulty | null | undefined;
  tags: string[];
}

export interface UpdateInterviewQuestionInput {
  title?: string | undefined;
  promptDetails?: string | null | undefined;
  difficulty?: InterviewDifficulty | null | undefined;
  tags?: string[] | undefined;
  solutionMarkdown?: string | null | undefined;
}

export interface GenerateInterviewSolutionInput {
  force?: boolean | undefined;
  customInstruction?: string | null | undefined;
  model?: string | null | undefined;
}

export interface GenerateInterviewSolutionResultDto {
  cached: boolean;
  question: InterviewQuestionDto;
}
