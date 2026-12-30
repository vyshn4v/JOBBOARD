import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent
} from 'react';
import type { HrContactDto } from '../../types/index.js';
import { getHrCompanies, isHrLinkedToCompany } from '../../utils/hrCompanies.js';
import { getHrEmails, getHrPhones } from '../../utils/hrContacts.js';
import { CautionBadge } from './CautionBadge.js';

interface HrMultiSelectProps {
  id: string;
  label: string;
  hrs: HrContactDto[];
  selectedIds: Set<string>;
  prioritizeCompanyId?: string | undefined;
  inlinePanel?: boolean | undefined;
  onChange: (nextSelected: Set<string>) => void;
}

export function HrMultiSelect({
  id,
  label,
  hrs,
  selectedIds,
  prioritizeCompanyId = '',
  inlinePanel = false,
  onChange
}: HrMultiSelectProps) {
  const panelId = useId();
  const searchId = useId();
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [isOpen, setIsOpen] = useState(inlinePanel);
  const [searchQuery, setSearchQuery] = useState('');

  const sortedHrs = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return [...hrs]
      .filter((hr) => {
        if (!query) {
          return true;
        }
        return [
          hr.fullName,
          hr.roleTitle ?? '',
          ...getHrEmails(hr),
          ...getHrPhones(hr),
          ...getHrCompanies(hr).map((company) => company.name)
        ]
          .join(' ')
          .toLowerCase()
          .includes(query);
      })
      .sort((a, b) => {
        const aMatch =
          prioritizeCompanyId && isHrLinkedToCompany(a, prioritizeCompanyId) ? 0 : 1;
        const bMatch =
          prioritizeCompanyId && isHrLinkedToCompany(b, prioritizeCompanyId) ? 0 : 1;
        if (aMatch !== bMatch) {
          return aMatch - bMatch;
        }
        return a.fullName.localeCompare(b.fullName);
      });
  }, [hrs, searchQuery, prioritizeCompanyId]);

  const selectedHrs = useMemo(
    () => hrs.filter((hr) => selectedIds.has(hr.id)),
    [hrs, selectedIds]
  );

  useEffect(() => {
    if (inlinePanel || !isOpen) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && !wrapperRef.current?.contains(target)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [inlinePanel, isOpen]);

  const toggleHr = (hrId: string) => {
    const next = new Set(selectedIds);
    if (next.has(hrId)) {
      next.delete(hrId);
    } else {
      next.add(hrId);
    }
    onChange(next);
  };

  const handlePanelKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!inlinePanel && event.key === 'Escape' && isOpen) {
      event.preventDefault();
      event.stopPropagation();
      setIsOpen(false);
      triggerRef.current?.focus();
    }
  };

  const triggerLabel =
    selectedHrs.length === 0
      ? 'Select HR contacts...'
      : selectedHrs.length === 1
        ? `1 selected: ${selectedHrs[0]?.fullName ?? ''}`
        : `${selectedHrs.length} HR contacts selected`;

  return (
    <div
      ref={wrapperRef}
      className="field hr-multiselect"
      onKeyDown={handlePanelKeyDown}
    >
      <label htmlFor={inlinePanel ? searchId : id}>{label}</label>

      <div className="hr-multiselect-control">
        {!inlinePanel ? (
          <button
            ref={triggerRef}
            id={id}
            type="button"
            className={`hr-multiselect-trigger ${selectedHrs.length === 0 ? 'is-placeholder' : ''}`}
            aria-expanded={isOpen}
            aria-controls={panelId}
            onClick={() => setIsOpen((prev) => !prev)}
          >
            <span className="hr-multiselect-value">{triggerLabel}</span>
            <span className="hr-multiselect-caret" aria-hidden="true">
              {isOpen ? '▴' : '▾'}
            </span>
          </button>
        ) : null}

        <div
          id={panelId}
          className={`hr-multiselect-panel ${inlinePanel ? 'is-inline' : ''}`}
          hidden={!inlinePanel && !isOpen}
        >
          <div className="hr-multiselect-header">
            {!inlinePanel ? (
              <label htmlFor={searchId} className="visually-hidden">
                Filter available HR contacts
              </label>
            ) : null}
            <input
              ref={searchInputRef}
              id={searchId}
              type="search"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="Search HR name, company, role, email, or phone"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
            />
            <div className="hr-multiselect-meta">
              <span className="field-hint">{selectedIds.size} selected</span>
              <div className="hr-multiselect-actions">
                {selectedIds.size > 0 ? (
                  <button
                    type="button"
                    className="btn-link btn-link-muted"
                    onClick={() => onChange(new Set())}
                  >
                    Clear
                  </button>
                ) : null}
                {!inlinePanel ? (
                  <button
                    type="button"
                    className="btn-link"
                    onClick={() => {
                      setIsOpen(false);
                      triggerRef.current?.focus();
                    }}
                  >
                    Done
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          <div className="hr-multiselect-list">
            {sortedHrs.length === 0 ? (
              <p className="hr-multiselect-empty">
                {hrs.length === 0
                  ? 'No saved HR contacts yet. Create one with + Create new HR.'
                  : 'No saved HR contacts match your search.'}
              </p>
            ) : (
              sortedHrs.map((hr) => {
                const isCompanyMatch =
                  Boolean(prioritizeCompanyId) && isHrLinkedToCompany(hr, prioritizeCompanyId);
                const companyNames = getHrCompanies(hr)
                  .map((company) => company.name)
                  .join(', ');
                return (
                  <label
                    key={hr.id}
                    className={`hr-option ${isCompanyMatch ? 'is-company-match' : ''}`}
                  >
                    <input
                      type="checkbox"
                      checked={selectedIds.has(hr.id)}
                      onChange={() => toggleHr(hr.id)}
                    />
                    <div className="hr-option-body">
                      <span className="caution-inline-row">
                        <span className="hr-option-name">{hr.fullName}</span>
                        {hr.cautiousApplicationCount > 0 ? (
                          <CautionBadge count={hr.cautiousApplicationCount} />
                        ) : null}
                      </span>
                      <span className="role-sub">
                        {companyNames ? `${companyNames} • ` : ''}
                        {hr.roleTitle || getHrEmails(hr)[0] || getHrPhones(hr)[0] || 'HR Contact'}
                      </span>
                    </div>
                  </label>
                );
              })
            )}
          </div>
        </div>
      </div>

      {!inlinePanel && selectedHrs.length > 0 ? (
        <div className="tag-list hr-selected-tags">
          {selectedHrs.map((hr) => (
            <span
              key={hr.id}
              className="stripe-tag"
              title={hr.companyName ? `${hr.fullName} (${hr.companyName})` : hr.fullName}
            >
              {hr.fullName}
              <button
                type="button"
                className="tag-remove-btn"
                aria-label={`Deselect HR ${hr.fullName}`}
                onClick={() => toggleHr(hr.id)}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
