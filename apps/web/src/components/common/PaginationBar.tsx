import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';

interface PaginationBarProps {
  ariaLabel: string;
  page: number;
  totalPages: number;
  total: number;
  loading?: boolean | undefined;
  onPageChange: (nextPage: number) => void;
}

type PageItem = number | 'ellipsis';

function buildPageItems(currentPage: number, totalPages: number): PageItem[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }
  const items: PageItem[] = [1];
  const windowStart = Math.max(2, currentPage - 1);
  const windowEnd = Math.min(totalPages - 1, currentPage + 1);

  if (windowStart > 2) {
    items.push('ellipsis');
  }
  for (let pageNumber = windowStart; pageNumber <= windowEnd; pageNumber += 1) {
    items.push(pageNumber);
  }
  if (windowEnd < totalPages - 1) {
    items.push('ellipsis');
  }
  items.push(totalPages);
  return items;
}

export function PaginationBar({
  ariaLabel,
  page,
  totalPages,
  total,
  loading = false,
  onPageChange
}: PaginationBarProps) {
  const safeTotalPages = Math.max(1, totalPages);
  const currentPage = Math.min(Math.max(1, page), safeTotalPages);
  const [jumpValue, setJumpValue] = useState(String(currentPage));
  const jumpId = useId();

  useEffect(() => {
    setJumpValue(String(currentPage));
  }, [currentPage]);

  const pageItems = useMemo(
    () => buildPageItems(currentPage, safeTotalPages),
    [currentPage, safeTotalPages]
  );

  if (total <= 0) {
    return null;
  }

  const goToPage = (nextPage: number) => {
    const clamped = Math.min(Math.max(1, nextPage), safeTotalPages);
    if (clamped !== currentPage) {
      onPageChange(clamped);
    }
  };

  const handleJumpSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = Number.parseInt(jumpValue, 10);
    if (Number.isNaN(parsed)) {
      setJumpValue(String(currentPage));
      return;
    }
    goToPage(parsed);
  };

  return (
    <nav className="lc-pagination-bar" aria-label={ariaLabel}>
      <div className="lc-pagination-pages">
        <button
          type="button"
          className="btn btn-outline btn-sm"
          disabled={currentPage <= 1 || loading}
          onClick={() => goToPage(1)}
        >
          First
        </button>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          disabled={currentPage <= 1 || loading}
          onClick={() => goToPage(currentPage - 1)}
        >
          Previous
        </button>

        {pageItems.map((entry, index) =>
          entry === 'ellipsis' ? (
            <span key={`ellipsis-${index}`} className="lc-page-ellipsis" aria-hidden="true">
              …
            </span>
          ) : (
            <button
              key={entry}
              type="button"
              className="btn btn-outline btn-sm lc-page-btn"
              aria-current={entry === currentPage ? 'page' : undefined}
              disabled={loading}
              onClick={() => goToPage(entry)}
            >
              {entry}
            </button>
          )
        )}

        <button
          type="button"
          className="btn btn-outline btn-sm"
          disabled={currentPage >= safeTotalPages || loading}
          onClick={() => goToPage(currentPage + 1)}
        >
          Next
        </button>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          disabled={currentPage >= safeTotalPages || loading}
          onClick={() => goToPage(safeTotalPages)}
        >
          Last
        </button>
      </div>

      {safeTotalPages > 1 ? (
        <form className="lc-page-jump" onSubmit={handleJumpSubmit}>
          <label htmlFor={jumpId} className="count-text">
            Go to page
          </label>
          <input
            id={jumpId}
            className="lc-page-input"
            type="number"
            min={1}
            max={safeTotalPages}
            value={jumpValue}
            onChange={(event) => setJumpValue(event.target.value)}
          />
          <button type="submit" className="btn btn-outline btn-sm" disabled={loading}>
            Go
          </button>
        </form>
      ) : null}
    </nav>
  );
}
