import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent
} from 'react';

export interface ComboboxOption {
  value: string;
  label: string;
  hint?: string | undefined;
}

interface SearchableComboboxProps {
  id: string;
  name: string;
  label: string;
  value: string;
  options: ComboboxOption[];
  placeholder?: string | undefined;
  loading?: boolean | undefined;
  disabled?: boolean | undefined;
  onInputChange: (nextValue: string) => void;
  onOptionSelect: (option: ComboboxOption) => void;
}

const MAX_VISIBLE_OPTIONS = 80;

export function SearchableCombobox({
  id,
  name,
  label,
  value,
  options,
  placeholder,
  loading = false,
  disabled = false,
  onInputChange,
  onOptionSelect
}: SearchableComboboxProps) {
  const listboxId = useId();
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const filtered = useMemo(() => {
    const query = value.trim().toLowerCase();
    if (!query) {
      return {
        items: options.slice(0, MAX_VISIBLE_OPTIONS),
        totalMatches: options.length
      };
    }

    const prefixMatches: ComboboxOption[] = [];
    const substringMatches: ComboboxOption[] = [];
    for (const option of options) {
      const lowerLabel = option.label.toLowerCase();
      const lowerValue = option.value.toLowerCase();
      const lowerHint = option.hint?.toLowerCase() ?? '';
      if (
        lowerLabel.startsWith(query) ||
        lowerValue === query ||
        lowerValue.startsWith(query) ||
        lowerHint === query
      ) {
        prefixMatches.push(option);
      } else if (
        lowerLabel.includes(query) ||
        lowerValue.includes(query) ||
        lowerHint.includes(query)
      ) {
        substringMatches.push(option);
      }
    }

    const combined = [...prefixMatches, ...substringMatches];
    return {
      items: combined.slice(0, MAX_VISIBLE_OPTIONS),
      totalMatches: combined.length
    };
  }, [options, value]);

  useEffect(() => {
    if (!isOpen || activeIndex < 0 || !listRef.current) {
      return;
    }
    const activeElement = listRef.current.children[activeIndex];
    if (activeElement instanceof HTMLElement) {
      activeElement.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex, isOpen]);

  const selectOption = (option: ComboboxOption) => {
    onOptionSelect(option);
    setIsOpen(false);
    setActiveIndex(-1);
  };

  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    const nextFocused = event.relatedTarget;
    if (nextFocused instanceof Node && wrapperRef.current?.contains(nextFocused)) {
      return;
    }
    setIsOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) {
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        setActiveIndex(filtered.items.length > 0 ? 0 : -1);
      } else if (filtered.items.length > 0) {
        setActiveIndex((prev) => (prev + 1 < filtered.items.length ? prev + 1 : 0));
      }
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        setActiveIndex(filtered.items.length > 0 ? filtered.items.length - 1 : -1);
      } else if (filtered.items.length > 0) {
        setActiveIndex((prev) => (prev > 0 ? prev - 1 : filtered.items.length - 1));
      }
      return;
    }

    if (event.key === 'Enter') {
      if (isOpen && activeIndex >= 0) {
        const selected = filtered.items[activeIndex];
        if (selected) {
          event.preventDefault();
          selectOption(selected);
        }
      } else {
        setIsOpen(false);
      }
      return;
    }

    if (event.key === 'Escape' && isOpen) {
      event.preventDefault();
      event.stopPropagation();
      setIsOpen(false);
      setActiveIndex(-1);
    }
  };

  const activeOptionId =
    isOpen && activeIndex >= 0 && filtered.items[activeIndex]
      ? `${id}-option-${activeIndex}`
      : undefined;

  return (
    <div className="field combobox-field" ref={wrapperRef} onBlur={handleBlur}>
      <label htmlFor={id}>{label}</label>
      <div className="combobox-control">
        <input
          ref={inputRef}
          id={id}
          name={name}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-activedescendant={activeOptionId}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          disabled={disabled}
          placeholder={placeholder}
          value={value}
          onFocus={() => {
            setIsOpen(true);
            setActiveIndex(-1);
          }}
          onClick={() => {
            if (!isOpen) {
              setIsOpen(true);
              setActiveIndex(-1);
            }
          }}
          onChange={(e) => {
            onInputChange(e.target.value);
            setIsOpen(true);
            setActiveIndex(-1);
          }}
          onKeyDown={handleKeyDown}
        />

        {value.length > 0 && !disabled ? (
          <button
            type="button"
            className="combobox-action-btn"
            aria-label={`Clear ${label}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onInputChange('');
              setActiveIndex(-1);
              setIsOpen(true);
              inputRef.current?.focus();
            }}
          >
            ×
          </button>
        ) : null}

        <button
          type="button"
          tabIndex={-1}
          className="combobox-action-btn"
          aria-label={`Toggle ${label} suggestions`}
          disabled={disabled}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setIsOpen((prev) => !prev);
            setActiveIndex(-1);
            inputRef.current?.focus();
          }}
        >
          ▾
        </button>

        <ul
          ref={listRef}
          id={listboxId}
          role="listbox"
          aria-label={`${label} suggestions`}
          className="combobox-listbox"
          hidden={!isOpen}
        >
          {loading ? (
            <li className="combobox-status" role="presentation">
              Loading {label.toLowerCase()} options...
            </li>
          ) : filtered.items.length === 0 ? (
            <li className="combobox-status" role="presentation">
              {options.length === 0
                ? `Type custom ${label.toLowerCase()} text.`
                : 'No match — keep typing to use custom text.'}
            </li>
          ) : (
            <>
              {filtered.items.map((option, index) => {
                const normalizedValue = value.trim().toLowerCase();
                const isSelected =
                  option.label.toLowerCase() === normalizedValue ||
                  option.value.toLowerCase() === normalizedValue;
                const isActive = index === activeIndex;
                return (
                  <li
                    key={`${option.value}:${option.label}`}
                    id={`${id}-option-${index}`}
                    role="option"
                    aria-selected={isSelected}
                    className={`combobox-option ${isActive ? 'is-active' : ''}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => selectOption(option)}
                  >
                    <span className="combobox-option-label">{option.label}</span>
                    {option.hint ? (
                      <span className="combobox-option-hint">{option.hint}</span>
                    ) : null}
                  </li>
                );
              })}
              {filtered.totalMatches > MAX_VISIBLE_OPTIONS ? (
                <li className="combobox-status" role="presentation">
                  Showing top {MAX_VISIBLE_OPTIONS} of {filtered.totalMatches} matches. Type to narrow.
                </li>
              ) : null}
            </>
          )}
        </ul>
      </div>
    </div>
  );
}
