import { useEffect, useId, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  parseSolvedLeetCodeJson,
  type ImportSolvedLeetCodeItemInput
} from '../../types/index.js';
import { ModalDialog } from '../common/ModalDialog.js';

export interface ImportProgressState {
  completedBatches: number;
  totalBatches: number;
  importedSoFar: number;
}

interface LeetCodeImportModalProps {
  open: boolean;
  busy: boolean;
  progress: ImportProgressState | null;
  onClose: () => void;
  onImport: (items: ImportSolvedLeetCodeItemInput[]) => Promise<void>;
}

export function LeetCodeImportModal({
  open,
  busy,
  progress,
  onClose,
  onImport
}: LeetCodeImportModalProps) {
  const [rawText, setRawText] = useState('');
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [parsedItems, setParsedItems] = useState<ImportSolvedLeetCodeItemInput[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);

  const fileId = useId();
  const fileHintId = useId();
  const textId = useId();
  const textHintId = useId();
  const progressId = useId();

  useEffect(() => {
    if (!open) {
      setRawText('');
      setSelectedFileName(null);
      setParsedItems([]);
      setParseError(null);
    }
  }, [open]);

  const parseInputText = (text: string) => {
    setRawText(text);
    if (!text.trim()) {
      setParsedItems([]);
      setParseError(null);
      return;
    }
    try {
      const extracted = parseSolvedLeetCodeJson(text);
      if (extracted.length === 0) {
        setParsedItems([]);
        setParseError('No solved problems found. Check that solved items have slugs or IDs.');
      } else {
        setParsedItems(extracted);
        setParseError(null);
      }
    } catch {
      setParsedItems([]);
      setParseError('Invalid JSON syntax.');
    }
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    setSelectedFileName(file.name);
    const content = await file.text();
    parseInputText(content);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (parsedItems.length === 0 || busy) {
      return;
    }
    await onImport(parsedItems);
  };

  return (
    <ModalDialog
      open={open}
      title="Import Solved Questions (JSON)"
      onClose={() => {
        if (!busy) {
          onClose();
        }
      }}
    >
      <form className="dialog-form" onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor={fileId}>Upload JSON file</label>
          <span id={fileHintId} className="field-hint">
            Supports LeetCode export JSON (stat_status_pairs), GraphQL problem arrays, or slug/URL lists. Processed in small 200-item chunks to keep server memory low.
          </span>
          <input
            id={fileId}
            type="file"
            accept=".json,application/json,text/plain"
            aria-describedby={fileHintId}
            disabled={busy}
            onChange={(event) => void handleFileChange(event)}
          />
          {selectedFileName ? (
            <span className="field-hint">Loaded file: {selectedFileName}</span>
          ) : null}
        </div>

        <div className="field">
          <label htmlFor={textId}>Or paste JSON / slugs</label>
          <span id={textHintId} className="field-hint">
            Example: [&quot;two-sum&quot;, &quot;combine-two-tables&quot;] or full JSON payload
          </span>
          <textarea
            id={textId}
            rows={5}
            data-autofocus="true"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-describedby={textHintId}
            aria-invalid={parseError ? 'true' : undefined}
            disabled={busy}
            value={rawText}
            onChange={(event) => parseInputText(event.target.value)}
          />
        </div>

        {parseError ? (
          <div className="alert-error" role="alert">
            {parseError}
          </div>
        ) : parsedItems.length > 0 ? (
          <output className="lc-import-summary" role="status" aria-live="polite">
            Detected <strong>{parsedItems.length.toLocaleString()}</strong> unique solved{' '}
            {parsedItems.length === 1 ? 'problem' : 'problems'} ready to mark as Solved (duplicates skipped automatically).
          </output>
        ) : null}

        {progress ? (
          <div className="lc-import-progress" role="status" aria-live="polite">
            <label htmlFor={progressId} className="count-text">
              Importing batch {progress.completedBatches} of {progress.totalBatches} (
              {progress.importedSoFar.toLocaleString()} saved)...
            </label>
            <progress
              id={progressId}
              className="lc-progress-bar"
              value={progress.completedBatches}
              max={progress.totalBatches}
            />
          </div>
        ) : null}

        <div className="dialog-actions">
          <button
            type="button"
            className="btn btn-outline"
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn btn-stripe"
            disabled={busy || parsedItems.length === 0}
          >
            {busy
              ? 'Importing...'
              : `Import ${parsedItems.length > 0 ? parsedItems.length.toLocaleString() : ''} Solved`}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
