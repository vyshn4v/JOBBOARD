import { useEffect, useId, useRef } from 'react';

export interface ToastNotice {
  id: number;
  message: string;
  tone: 'info' | 'error';
}

interface ToastRegionProps {
  notice: ToastNotice | null;
  onDismiss: () => void;
}

export function ToastRegion({ notice, onDismiss }: ToastRegionProps) {
  const toastId = useId();
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const pauseRef = useRef(false);
  const supportsPopover =
    typeof HTMLElement !== 'undefined' && Object.hasOwn(HTMLElement.prototype, 'popover');

  useEffect(() => {
    window.clearTimeout(timerRef.current);
    const el = popoverRef.current;
    if (!el || !notice) {
      if (el && supportsPopover && el.matches(':popover-open')) {
        try {
          el.hidePopover();
        } catch {
          
        }
      }
      return;
    }

    let cancelled = false;
    let rafId = 0;

    const scheduleDismiss = () => {
      window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        if (!pauseRef.current) {
          onDismiss();
        }
      }, 4000);
    };

    const showToast = () => {
      if (cancelled || document.querySelector('dialog[open]')) {
        return;
      }
      if (supportsPopover) {
        if (!el.matches(':popover-open')) {
          try {
            el.showPopover();
          } catch {
            
          }
        }
      } else {
        el.classList.add('is-open-fallback');
      }
      scheduleDismiss();
    };

    if (document.querySelector('dialog[open]')) {
      rafId = window.requestAnimationFrame(showToast);
    } else {
      showToast();
    }

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerRef.current);
      if (!supportsPopover) {
        el.classList.remove('is-open-fallback');
      }
    };
  }, [notice, onDismiss, supportsPopover]);

  const popoverAttrs = supportsPopover
    ? ({ popover: 'manual' } as Record<string, string>)
    : {};
  const closeButtonAttrs = supportsPopover
    ? ({ popovertarget: toastId, popovertargetaction: 'hide' } as Record<string, string>)
    : {};

  return (
    <>
      <div className="visually-hidden" aria-live="polite" role="status">
        {notice ? notice.message : ''}
      </div>
      <div role="region" aria-label="Notifications" className="toast-region">
        {notice ? (
          <div
            id={toastId}
            ref={popoverRef}
            className={`status-toast ${notice.tone === 'error' ? 'is-error' : ''}`}
            {...popoverAttrs}
            onFocusCapture={() => {
              pauseRef.current = true;
            }}
            onBlurCapture={() => {
              pauseRef.current = false;
            }}
          >
            <span className="status-toast-message">{notice.message}</span>
            <button
              type="button"
              className="toast-close-btn"
              onClick={onDismiss}
              aria-label="Close notification"
              {...closeButtonAttrs}
            >
              Close
            </button>
          </div>
        ) : null}
      </div>
    </>
  );
}
