import type {
  InterviewDifficulty,
  InterviewTagDto
} from '@jobboard/shared';

export interface InterviewQuestion {
  id: string;
  userId: string;
  title: string;
  promptDetails: string | null;
  difficulty: InterviewDifficulty | null;
  tags: InterviewTagDto[];
  solutionMarkdown: string | null;
  solutionProvider: string | null;
  solutionModel: string | null;
  solutionGeneratedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface InterviewSolutionGenerationRequest {
  title: string;
  promptDetails: string | null;
  difficulty: InterviewDifficulty | null;
  tags: InterviewTagDto[];
  customInstruction: string | null;
  model: string | null;
}

export interface InterviewSolutionGenerationResult {
  markdown: string;
  provider: string;
  model: string;
}
