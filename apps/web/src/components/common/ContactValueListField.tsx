import { useRef } from 'react';

interface ContactValueListFieldProps {
  idPrefix: string;
  legend: string;
  itemLabel: string;
  addLabel: string;
  namePrefix: string;
  type: 'email' | 'tel';
  autoComplete: 'email' | 'tel';
  placeholder: string;
  values: string[];
  onChange: (nextValues: string[]) => void;
  errorMessage?: string;
  maxItems?: number;
}

export function ContactValueListField({
  idPrefix,
  legend,
  itemLabel,
  addLabel,
  namePrefix,
  type,
  autoComplete,
  placeholder,
  values,
  onChange,
  errorMessage,
  maxItems = 20
}: ContactValueListFieldProps) {
  const nextKeyRef = useRef(0);
  const rowKeysRef = useRef<number[]>([]);
  const safeValues = values.length > 0 ? values : [''];

  while (rowKeysRef.current.length < safeValues.length) {
    nextKeyRef.current += 1;
    rowKeysRef.current.push(nextKeyRef.current);
  }
  if (rowKeysRef.current.length > safeValues.length) {
    rowKeysRef.current = rowKeysRef.current.slice(0, safeValues.length);
  }

  const handleValueChange = (index: number, nextValue: string) => {
    const next = safeValues.map((item, idx) => (idx === index ? nextValue : item));
    onChange(next);
  };

  const handleAdd = () => {
    if (safeValues.length >= maxItems) {
      return;
    }
    nextKeyRef.current += 1;
    rowKeysRef.current = [...rowKeysRef.current, nextKeyRef.current];
    onChange([...safeValues, '']);
  };

  const handleRemove = (index: number) => {
    if (safeValues.length <= 1) {
      onChange(['']);
      return;
    }
    rowKeysRef.current = rowKeysRef.current.filter((_, idx) => idx !== index);
    onChange(safeValues.filter((_, idx) => idx !== index));
  };

  return (
    <fieldset className="contact-list-fieldset">
      <legend>{legend}</legend>
      <div className="contact-list-rows">
        {safeValues.map((value, index) => {
          const rowKey = rowKeysRef.current[index] ?? index;
          const inputId = `${idPrefix}-${rowKey}`;
          const errorId = `${idPrefix}-error-${rowKey}`;
          const labelText =
            safeValues.length === 1
              ? itemLabel
              : index === 0
                ? `${itemLabel} 1 (Primary)`
                : `${itemLabel} ${index + 1}`;
          return (
            <div key={rowKey} className="contact-list-row">
              <div className="field contact-row-input">
                <label
                  htmlFor={inputId}
                  className={safeValues.length === 1 ? 'visually-hidden' : undefined}
                >
                  {labelText}
                </label>
                <input
                  id={inputId}
                  name={`${namePrefix}[]`}
                  type={type}
                  autoComplete={autoComplete}
                  autoCorrect={type === 'email' ? 'off' : undefined}
                  autoCapitalize={type === 'email' ? 'none' : undefined}
                  spellCheck={type === 'email' ? false : undefined}
                  placeholder={placeholder}
                  value={value}
                  aria-invalid="false"
                  data-error={errorMessage ? errorId : undefined}
                  onChange={(event) => handleValueChange(index, event.target.value)}
                />
                {errorMessage ? (
                  <span id={errorId} className="error-msg">
                    {errorMessage}
                  </span>
                ) : null}
              </div>
              {safeValues.length > 1 ? (
                <button
                  type="button"
                  className="btn btn-outline btn-sm contact-row-remove has-visible-label"
                  aria-label={`Remove ${itemLabel.toLowerCase()} ${index + 1}`}
                  onClick={() => handleRemove(index)}
                >
                  Remove
                </button>
              ) : null}
            </div>
          );
        })}
      </div>
      {safeValues.length < maxItems ? (
        <button
          type="button"
          className="btn-link contact-list-add"
          onClick={handleAdd}
        >
          {addLabel}
        </button>
      ) : null}
    </fieldset>
  );
}
