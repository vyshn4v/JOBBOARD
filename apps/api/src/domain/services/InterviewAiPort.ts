import type { InterviewAiStatusDto } from '@jobboard/shared';
import type {
  InterviewSolutionGenerationRequest,
  InterviewSolutionGenerationResult
} from '../entities/InterviewQuestion.js';

export interface InterviewAiStreamCallbacks {
  onGenerationStart?: (() => void) | undefined;
  onDelta?: ((chunk: string) => void | Promise<void>) | undefined;
  signal?: AbortSignal | undefined;
}

export interface InterviewAiPort {
  getStatus(signal?: AbortSignal): Promise<InterviewAiStatusDto>;
  generateSolution(
    request: InterviewSolutionGenerationRequest,
    callbacks?: InterviewAiStreamCallbacks
  ): Promise<InterviewSolutionGenerationResult>;
}
