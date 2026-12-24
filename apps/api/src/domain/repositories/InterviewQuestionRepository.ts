import type {
  InterviewBankSort,
  InterviewDifficulty,
  InterviewQuestionDto,
  InterviewSolutionFilter,
  InterviewTagDto,
  InterviewTagMatchMode,
  InterviewTagOptionDto
} from '@jobboard/shared';

export interface InterviewQuestionListFilters {
  query?: string;
  tags?: string[];
  tagMode?: InterviewTagMatchMode;
  solution?: InterviewSolutionFilter;
  difficulty?: InterviewDifficulty;
  sort?: InterviewBankSort;
}

export interface InterviewQuestionListData {
  items: InterviewQuestionDto[];
  totalCount: number;
  solvedCount: number;
  tags: InterviewTagOptionDto[];
}

export interface CreateInterviewQuestionParams {
  title: string;
  promptDetails: string | null;
  difficulty: InterviewDifficulty | null;
  tags: InterviewTagDto[];
}

export interface UpdateInterviewQuestionParams {
  title?: string;
  promptDetails?: string | null;
  difficulty?: InterviewDifficulty | null;
  tags?: InterviewTagDto[];
  solutionMarkdown?: string | null;
}

export interface SaveInterviewSolutionParams {
  solutionMarkdown: string;
  provider: string;
  model: string;
}

export interface InterviewQuestionRepository {
  listByUser(
    userId: string,
    filters: InterviewQuestionListFilters
  ): Promise<InterviewQuestionListData>;
  listTagsByUser(userId: string): Promise<InterviewTagOptionDto[]>;
  findById(userId: string, questionId: string): Promise<InterviewQuestionDto | null>;
  create(userId: string, params: CreateInterviewQuestionParams): Promise<InterviewQuestionDto>;
  update(
    userId: string,
    questionId: string,
    params: UpdateInterviewQuestionParams
  ): Promise<InterviewQuestionDto | null>;
  saveSolution(
    userId: string,
    questionId: string,
    params: SaveInterviewSolutionParams
  ): Promise<InterviewQuestionDto | null>;
  delete(userId: string, questionId: string): Promise<boolean>;
}
