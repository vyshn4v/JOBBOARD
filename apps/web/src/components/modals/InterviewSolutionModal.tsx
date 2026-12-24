import { hasInterviewSolution } from '../../api/interviewBankApi.js';
import type { InterviewQuestionDto } from '../../types/index.js';
import { MarkdownViewer } from '../interviewBank/MarkdownViewer.js';
import { ModalDialog } from '../common/ModalDialog.js';

interface InterviewSolutionModalProps {
  question: InterviewQuestionDto | null;
  isGenerating: boolean;
  onClose: () => void;
  onRequestRegenerate: (question: InterviewQuestionDto) => void;
}

export function InterviewSolutionModal({
  question,
  isGenerating,
  onClose,
  onRequestRegenerate
}: InterviewSolutionModalProps) {
  const hasSolution = hasInterviewSolution(question);

  return (
    <ModalDialog
      open={Boolean(question)}
      title="Interview Solution"
      dialogClassName="ib-solution-dialog"
      onClose={onClose}
    >
      {question ? (
        <div className="ib-solution-shell">
          <section className="ib-question-banner" aria-label="Question">
            <h2 className="ib-question-heading">{question.title}</h2>
            {question.promptDetails ? (
              <p className="ib-question-details">{question.promptDetails}</p>
            ) : null}
          </section>

          <div className="ib-solution-viewport" tabIndex={0}>
            {isGenerating ? (
              <div className="ib-modal-generating">
                <progress
                  aria-label="Generating AI solution"
                  className="ib-row-spinner"
                />
                <p className="ib-empty-solution">Generating AI solution...</p>
              </div>
            ) : hasSolution && question.solutionMarkdown ? (
              <MarkdownViewer markdown={question.solutionMarkdown} />
            ) : (
              <p className="ib-empty-solution">No solution generated yet.</p>
            )}
          </div>

          <div className="ib-solution-actions">
            <button
              type="button"
              className="btn btn-stripe"
              disabled={isGenerating}
              data-autofocus="true"
              onClick={() => onRequestRegenerate(question)}
            >
              {isGenerating
                ? 'Generating...'
                : hasSolution
                  ? 'Regenerate solution'
                  : 'Generate solution'}
            </button>
          </div>
        </div>
      ) : null}
    </ModalDialog>
  );
}
