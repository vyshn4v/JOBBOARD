import {
  useEffect,
  useId,
  useMemo,
  useState,
  type FormEvent,
  type KeyboardEvent
} from 'react';
import {
  createInterviewQuestion,
  updateInterviewQuestion
} from '../../api/interviewBankApi.js';
import {
  INTERVIEW_DIFFICULTIES,
  MAX_INTERVIEW_TAGS_PER_QUESTION,
  SUGGESTED_INTERVIEW_TAGS,
  normalizeInterviewTagList,
  type InterviewDifficulty,
  type InterviewQuestionDto,
  type InterviewTagOptionDto
} from '../../types/index.js';
import { ModalDialog } from '../common/ModalDialog.js';

interface InterviewQuestionModalProps {
  open: boolean;
  editingQuestion: InterviewQuestionDto | null;
  existingTags: InterviewTagOptionDto[];
  onClose: () => void;
  onSaved: (saved: InterviewQuestionDto, isEdit: boolean) => void;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

export function InterviewQuestionModal({
  open,
  editingQuestion,
  existingTags,
  onClose,
  onSaved,
  onNotify
}: InterviewQuestionModalProps) {
  const [title, setTitle] = useState('');
  const [promptDetails, setPromptDetails] = useState('');
  const [difficulty, setDifficulty] = useState<InterviewDifficulty | ''>('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const titleId = useId();
  const titleErrorId = useId();
  const detailsId = useId();
  const difficultyId = useId();
  const tagInputId = useId();

  useEffect(() => {
    if (!open) {
      return;
    }
    setErrorMessage(null);
    setTagDraft('');
    if (editingQuestion) {
      setTitle(editingQuestion.title);
      setPromptDetails(editingQuestion.promptDetails ?? '');
      setDifficulty(editingQuestion.difficulty ?? '');
      setTags(editingQuestion.tags.map((tag) => tag.slug));
    } else {
      setTitle('');
      setPromptDetails('');
      setDifficulty('');
      setTags([]);
    }
  }, [open, editingQuestion]);

  const suggestionPool = useMemo(() => {
    const merged = new Set<string>();
    for (const tag of existingTags) {
      merged.add(tag.slug);
    }
    for (const preset of SUGGESTED_INTERVIEW_TAGS) {
      merged.add(preset);
    }
    return Array.from(merged).filter((slug) => !tags.includes(slug)).slice(0, 14);
  }, [existingTags, tags]);

  const commitDraftTags = (rawInput: string) => {
    if (!rawInput.trim()) {
      setTagDraft('');
      return tags;
    }
    const normalized = normalizeInterviewTagList([...tags, rawInput]).map((tag) => tag.slug);
    setTags(normalized);
    setTagDraft('');
    return normalized;
  };

  const addSingleTag = (slug: string) => {
    const normalized = normalizeInterviewTagList([...tags, slug]).map((tag) => tag.slug);
    setTags(normalized);
  };

  const removeTag = (slugToRemove: string) => {
    setTags((prev) => prev.filter((slug) => slug !== slugToRemove));
  };

  const handleTagKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) {
      return;
    }
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      commitDraftTags(tagDraft);
    } else if (event.key === 'Backspace' && tagDraft.length === 0 && tags.length > 0) {
      setTags((prev) => prev.slice(0, -1));
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.checkValidity()) {
      form.reportValidity();
      const firstInvalid = form.querySelector(':invalid');
      if (firstInvalid instanceof HTMLElement) {
        firstInvalid.focus();
      }
      return;
    }

    const finalTags = commitDraftTags(tagDraft);
    setSubmitting(true);
    setErrorMessage(null);

    try {
      const payload = {
        title: title.trim(),
        promptDetails: promptDetails.trim() || null,
        difficulty: difficulty === '' ? null : difficulty,
        tags: finalTags
      };

      const saved = editingQuestion
        ? await updateInterviewQuestion(editingQuestion.id, payload)
        : await createInterviewQuestion(payload);

      onSaved(saved, Boolean(editingQuestion));
      onNotify(
        editingQuestion
          ? 'Updated interview question.'
          : 'Added question to Interview Bank.'
      );
      onClose();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to save interview question.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      title={editingQuestion ? 'Edit interview question' : 'Add interview question'}
      onClose={onClose}
    >
      <form className="dialog-form" onSubmit={handleSubmit} noValidate>
        {errorMessage ? (
          <div className="alert-error" role="alert">
            {errorMessage}
          </div>
        ) : null}

        <div className="field">
          <label htmlFor={titleId}>
            Question <span aria-hidden="true">*</span>
          </label>
          <input
            id={titleId}
            name="title"
            type="text"
            required
            maxLength={500}
            autoFocus
            data-autofocus="true"
            placeholder="e.g. How does JavaScript event loop handle microtasks vs macrotasks?"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            data-error={titleErrorId}
          />
          <span id={titleErrorId} className="error-msg">
            Please enter the interview question.
          </span>
        </div>

        <div className="field">
          <label htmlFor={detailsId}>Context / Follow-up Notes</label>
          <textarea
            id={detailsId}
            name="promptDetails"
            rows={3}
            maxLength={4000}
            placeholder="Optional constraints, company round context, or follow-up prompt..."
            value={promptDetails}
            onChange={(event) => setPromptDetails(event.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor={difficultyId}>Difficulty</label>
          <select
            id={difficultyId}
            name="difficulty"
            value={difficulty}
            onChange={(event) =>
              setDifficulty(event.target.value as InterviewDifficulty | '')
            }
          >
            <option value="">Unspecified</option>
            {INTERVIEW_DIFFICULTIES.map((level) => (
              <option key={level} value={level}>
                {level === 'EASY' ? 'Easy' : level === 'MEDIUM' ? 'Medium' : 'Hard'}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor={tagInputId}>
            Topic Tags ({tags.length}/{MAX_INTERVIEW_TAGS_PER_QUESTION})
          </label>
          <div className="ib-tag-input-row">
            <input
              id={tagInputId}
              name="tags"
              type="text"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="Type tags like js, sql, dsa and press Enter"
              value={tagDraft}
              onChange={(event) => setTagDraft(event.target.value)}
              onKeyDown={handleTagKeyDown}
            />
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={tagDraft.trim().length === 0}
              onClick={() => commitDraftTags(tagDraft)}
            >
              Add tag
            </button>
          </div>

          {tags.length > 0 ? (
            <div className="tag-list ib-selected-tag-list">
              {tags.map((slug) => (
                <span key={slug} className="stripe-tag ib-tag-pill">
                  <span>{slug}</span>
                  <button
                    type="button"
                    className="tag-remove-btn"
                    aria-label={`Remove tag ${slug}`}
                    onClick={() => removeTag(slug)}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          ) : null}

          {suggestionPool.length > 0 ? (
            <div className="ib-suggestions-wrap">
              <span className="field-hint">Quick tags:</span>
              <div className="lc-tag-list">
                {suggestionPool.map((slug) => (
                  <button
                    key={slug}
                    type="button"
                    className="lc-tag-chip"
                    onClick={() => addSingleTag(slug)}
                  >
                    + {slug}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        <div className="dialog-actions">
          <button
            type="button"
            className="btn btn-outline"
            disabled={submitting}
            onClick={onClose}
          >
            Cancel
          </button>
          <button type="submit" className="btn btn-stripe" disabled={submitting}>
            {submitting
              ? 'Saving...'
              : editingQuestion
                ? 'Save changes'
                : 'Save question'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
