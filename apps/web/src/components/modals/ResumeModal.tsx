import { useEffect, useState, type FormEvent } from 'react';
import {
  createResumeRecord,
  createResumeUploadSession,
  inferResumeMimeType,
  uploadFileDirectlyToDrive
} from '../../api/resumesApi.js';
import {
  ALLOWED_RESUME_MIME_TYPES,
  MAX_RESUME_FILE_SIZE_BYTES,
  type ResumeDto
} from '../../types/index.js';
import { ModalDialog } from '../common/ModalDialog.js';

interface ResumeModalProps {
  open: boolean;
  initialTitle?: string | undefined;
  onClose: () => void;
  onCreated: (resume: ResumeDto) => void;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

export function ResumeModal({
  open,
  initialTitle = '',
  onClose,
  onCreated,
  onNotify
}: ResumeModalProps) {
  const [mode, setMode] = useState<'upload' | 'url'>('upload');
  const [title, setTitle] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [driveUrl, setDriveUrl] = useState('');
  const [uploadStage, setUploadStage] = useState<string | null>(null);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setTitle(initialTitle);
      setFile(null);
      setDriveUrl('');
      setUploadStage(null);
      setUploadPercent(0);
      setErrorMessage(null);
    }
  }, [open, initialTitle]);

  const handleClose = () => {
    if (submitting) {
      return;
    }
    setErrorMessage(null);
    setUploadStage(null);
    onClose();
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

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setErrorMessage('Please enter a resume title.');
      return;
    }

    if (mode === 'upload') {
      if (!file) {
        setErrorMessage('Please choose a PDF, DOC, or DOCX file to upload.');
        return;
      }
      const detectedMime = inferResumeMimeType(file);
      if (!(ALLOWED_RESUME_MIME_TYPES as readonly string[]).includes(detectedMime)) {
        setErrorMessage('Unsupported file format. Please choose a PDF, DOC, or DOCX resume.');
        return;
      }
      if (file.size <= 0 || file.size > MAX_RESUME_FILE_SIZE_BYTES) {
        setErrorMessage('Resume file must be larger than 0 bytes and at most 10 MB.');
        return;
      }
    } else if (!driveUrl.trim()) {
      setErrorMessage('Please enter a Google Drive URL.');
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      let saved: ResumeDto;
      if (mode === 'upload' && file) {
        const mimeType = inferResumeMimeType(file);
        setUploadPercent(0);
        setUploadStage('1. Assigning version and requesting Drive upload URL...');
        const uploadSession = await createResumeUploadSession({
          fileName: file.name,
          mimeType,
          fileSizeBytes: file.size
        });

        setUploadStage(`2. Uploading ${uploadSession.fileName} directly to Drive...`);
        const uploaded = await uploadFileDirectlyToDrive(
          uploadSession.uploadUrl,
          file,
          (pct) => setUploadPercent(pct)
        );

        setUploadStage('3. Saving versioned resume record...');
        saved = await createResumeRecord({
          title: trimmedTitle,
          version: uploadSession.version,
          fileName: uploadSession.fileName,
          mimeType,
          fileSizeBytes: file.size,
          driveFileId: uploaded.id
        });
      } else {
        saved = await createResumeRecord({
          title: trimmedTitle,
          driveUrl: driveUrl.trim()
        });
      }

      onCreated(saved);
      setUploadStage(null);
      onClose();
      onNotify(`Saved ${saved.title} (v${saved.version} • ${saved.fileName}).`);
    } catch (error) {
      setUploadStage(null);
      setErrorMessage(error instanceof Error ? error.message : 'Unable to save resume.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog open={open} title="Add resume" onClose={handleClose}>
      <form className="dialog-form" onSubmit={handleSubmit} noValidate>
        {errorMessage ? (
          <div className="alert-error" role="alert">
            {errorMessage}
          </div>
        ) : null}

        <div className="mode-tabs">
          <label className="mode-tab">
            <input
              type="radio"
              name="modalResumeMode"
              value="upload"
              checked={mode === 'upload'}
              onChange={() => setMode('upload')}
            />
            <span>Upload to Drive</span>
          </label>
          <label className="mode-tab">
            <input
              type="radio"
              name="modalResumeMode"
              value="url"
              checked={mode === 'url'}
              onChange={() => setMode('url')}
            />
            <span>Paste Drive URL</span>
          </label>
        </div>

        <div className="field">
          <label htmlFor="modal-resume-title">
            Resume Title <span aria-hidden="true">*</span>
          </label>
          <input
            id="modal-resume-title"
            name="title"
            type="text"
            required
            data-autofocus
            placeholder="e.g. Backend Node.js Resume"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            data-error="modal-resume-title-error"
          />
          <span id="modal-resume-title-error" className="error-msg">
            Please enter a resume title.
          </span>
        </div>

        {mode === 'upload' ? (
          <>
            <div className="field">
              <label htmlFor="modal-resume-file">
                Select PDF / DOC / DOCX <span aria-hidden="true">*</span>
              </label>
              <input
                id="modal-resume-file"
                name="file"
                type="file"
                accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={(e) => {
                  const chosen = e.target.files?.[0] ?? null;
                  setFile(chosen);
                  if (chosen && !title.trim()) {
                    setTitle(chosen.name.replace(/\.[^.]+$/, ''));
                  }
                }}
              />
              <span className="field-hint">
                Same-named uploads automatically increment and attach _v1, _v2, ... in Drive.
              </span>
            </div>

            {uploadStage ? (
              <div className="upload-status-box">
                <div className="upload-meta">
                  <span>{uploadStage}</span>
                  <span>{uploadPercent}%</span>
                </div>
                <progress value={uploadPercent} max={100} />
              </div>
            ) : null}
          </>
        ) : (
          <div className="field">
            <label htmlFor="modal-resume-drive-url">
              Google Drive URL <span aria-hidden="true">*</span>
            </label>
            <input
              id="modal-resume-drive-url"
              name="driveUrl"
              type="url"
              required
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="https://drive.google.com/file/d/.../view"
              value={driveUrl}
              onChange={(e) => setDriveUrl(e.target.value)}
              data-error="modal-resume-url-error"
            />
            <span id="modal-resume-url-error" className="error-msg">
              Enter a valid URL starting with https:// or http://.
            </span>
          </div>
        )}

        <div className="dialog-actions">
          <button type="button" className="btn btn-outline" onClick={handleClose} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="btn btn-stripe" disabled={submitting}>
            {submitting ? 'Saving...' : 'Save resume'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
