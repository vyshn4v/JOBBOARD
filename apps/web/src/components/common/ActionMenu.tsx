import {
  useCallback,
  useEffect,
  useId,
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode
} from 'react';

export interface ActionMenuItem {
  key: string;
  label: string;
  ariaLabel?: string | undefined;
  icon?: ReactNode | undefined;
  href?: string | undefined;
  target?: string | undefined;
  rel?: string | undefined;
  tone?: 'default' | 'danger' | undefined;
  disabled?: boolean | undefined;
  dividerBefore?: boolean | undefined;
  onSelect?: (() => void) | undefined;
}

interface ActionMenuProps {
  label: string;
  triggerAriaLabel: string;
  items: ActionMenuItem[];
}

const HOVER_CLOSE_DELAY_MS = 160;
const HOVER_CLICK_GUARD_MS = 450;

function supportsInvokerCommands(): boolean {
  return (
    typeof HTMLButtonElement !== 'undefined' &&
    'commandForElement' in HTMLButtonElement.prototype
  );
}

function supportsFocusGroup(): boolean {
  return (
    typeof HTMLElement !== 'undefined' &&
    'focusGroup' in HTMLElement.prototype
  );
}

function canDeviceHover(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(hover: hover)').matches;
}

function isPopoverCurrentlyOpen(el: HTMLElement): boolean {
  try {
    return el.matches(':popover-open');
  } catch {
    return false;
  }
}

function getFocusableMenuItems(group: HTMLElement): HTMLElement[] {
  return Array.from(group.querySelectorAll<HTMLElement>('a, button')).filter((item) => {
    if (item instanceof HTMLButtonElement && item.disabled) {
      return false;
    }
    return item.getAttribute('aria-disabled') !== 'true';
  });
}

export function ActionMenu({ label, triggerAriaLabel, items }: ActionMenuProps) {
  const triggerId = useId();
  const menuId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const groupRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const openedByHoverRef = useRef(false);
  const hoverOpenedAtRef = useRef(0);
  const enterOnOpenRef = useRef(false);
  const pointerDownTriggerRef = useRef(false);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const positionFallback = useCallback(() => {
    const trigger = triggerRef.current;
    const popover = popoverRef.current;
    if (!trigger || !popover || CSS.supports('position-area', 'block-end')) {
      return;
    }
    const triggerRect = trigger.getBoundingClientRect();
    const menuRect = popover.getBoundingClientRect();
    const gap = 4;
    const belowTop = triggerRect.bottom + gap;
    const top =
      belowTop + menuRect.height > window.innerHeight
        ? Math.max(8, triggerRect.top - menuRect.height - gap)
        : belowTop;
    const preferredLeft = triggerRect.right - menuRect.width;
    const maxLeft = Math.max(8, window.innerWidth - menuRect.width - 8);
    const left = Math.min(Math.max(8, preferredLeft), maxLeft);
    popover.style.top = `${top}px`;
    popover.style.left = `${left}px`;
  }, []);

  const openPopover = useCallback(() => {
    const trigger = triggerRef.current;
    const popover = popoverRef.current;
    if (!trigger || !popover || isPopoverCurrentlyOpen(popover)) {
      return;
    }
    try {
      (popover as HTMLElement & { showPopover: (options?: { source?: Element }) => void }).showPopover({
        source: trigger
      });
    } catch {
      try {
        popover.showPopover();
      } catch {
        return;
      }
    }
    positionFallback();
  }, [positionFallback]);

  const hidePopover = useCallback(() => {
    clearCloseTimer();
    const popover = popoverRef.current;
    if (!popover || !isPopoverCurrentlyOpen(popover)) {
      return;
    }
    try {
      popover.hidePopover();
    } catch {
      void 0;
    }
  }, [clearCloseTimer]);

  const scheduleHoverClose = useCallback(() => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      if (openedByHoverRef.current) {
        hidePopover();
      }
    }, HOVER_CLOSE_DELAY_MS);
  }, [clearCloseTimer, hidePopover]);

  useEffect(() => {
    const trigger = triggerRef.current;
    const popover = popoverRef.current;
    const group = groupRef.current;
    if (!trigger || !popover || !group) {
      return;
    }

    const handleToggle = (event: Event) => {
      const toggleEvent = event as Event & { newState?: string };
      const isOpen = toggleEvent.newState === 'open';
      trigger.setAttribute('aria-expanded', isOpen ? 'true' : 'false');

      if (isOpen) {
        positionFallback();
        if (enterOnOpenRef.current) {
          enterOnOpenRef.current = false;
          const focusables = getFocusableMenuItems(group);
          focusables[0]?.focus({ preventScroll: true });
        } else if (pointerDownTriggerRef.current) {
          pointerDownTriggerRef.current = false;
          trigger.focus({ preventScroll: true });
        }
      } else {
        clearCloseTimer();
        openedByHoverRef.current = false;
        enterOnOpenRef.current = false;
        pointerDownTriggerRef.current = false;
      }
    };

    const handleDocumentFocusIn = (event: FocusEvent) => {
      if (!isPopoverCurrentlyOpen(popover)) {
        return;
      }
      const target = event.target;
      if (
        target instanceof Node &&
        !trigger.contains(target) &&
        !popover.contains(target)
      ) {
        hidePopover();
      }
    };

    popover.addEventListener('toggle', handleToggle);
    document.addEventListener('focusin', handleDocumentFocusIn);

    let cleanupFallback: (() => void) | undefined;
    if (!supportsFocusGroup()) {
      group.setAttribute('role', 'menu');
      group.querySelectorAll<HTMLElement>('a, button').forEach((item) => {
        if (!item.hasAttribute('role')) {
          item.setAttribute('role', 'menuitem');
        }
      });
      const handleFallbackArrows = (event: KeyboardEvent) => {
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
          return;
        }
        const focusables = getFocusableMenuItems(group);
        if (focusables.length === 0) {
          return;
        }
        const current = focusables.indexOf(document.activeElement as HTMLElement);
        const nextIndex =
          event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? focusables.length - 1
              : current < 0
                ? 0
                : (current + (event.key === 'ArrowUp' ? -1 : 1) + focusables.length) %
                  focusables.length;
        event.preventDefault();
        event.stopImmediatePropagation();
        focusables[nextIndex]?.focus({ preventScroll: true });
      };
      group.addEventListener('keydown', handleFallbackArrows, true);
      cleanupFallback = () => {
        group.removeEventListener('keydown', handleFallbackArrows, true);
      };
    }

    return () => {
      clearCloseTimer();
      popover.removeEventListener('toggle', handleToggle);
      document.removeEventListener('focusin', handleDocumentFocusIn);
      cleanupFallback?.();
    };
  }, [clearCloseTimer, hidePopover, positionFallback, items]);

  const handleTriggerPointerEnter = () => {
    if (!canDeviceHover()) {
      return;
    }
    clearCloseTimer();
    const popover = popoverRef.current;
    if (popover && !isPopoverCurrentlyOpen(popover)) {
      openedByHoverRef.current = true;
      hoverOpenedAtRef.current = performance.now();
      openPopover();
    }
  };

  const handleTriggerPointerLeave = () => {
    if (!canDeviceHover() || !openedByHoverRef.current) {
      return;
    }
    scheduleHoverClose();
  };

  const handleTriggerPointerDown = () => {
    pointerDownTriggerRef.current = true;
  };

  const handleTriggerClick = (event: ReactMouseEvent<HTMLButtonElement>) => {
    const popover = popoverRef.current;
    if (!popover) {
      return;
    }

    if (event.detail === 0) {
      pointerDownTriggerRef.current = false;
      openedByHoverRef.current = false;
      if (!isPopoverCurrentlyOpen(popover)) {
        enterOnOpenRef.current = true;
      }
      return;
    }

    if (
      openedByHoverRef.current &&
      isPopoverCurrentlyOpen(popover) &&
      performance.now() - hoverOpenedAtRef.current < HOVER_CLICK_GUARD_MS
    ) {
      event.preventDefault();
      openedByHoverRef.current = false;
      pointerDownTriggerRef.current = false;
      return;
    }

    openedByHoverRef.current = false;
  };

  const handleTriggerKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'ArrowDown') {
      return;
    }
    const popover = popoverRef.current;
    const group = groupRef.current;
    if (!popover || !group) {
      return;
    }
    event.preventDefault();
    openedByHoverRef.current = false;
    if (isPopoverCurrentlyOpen(popover)) {
      getFocusableMenuItems(group)[0]?.focus({ preventScroll: true });
      return;
    }
    enterOnOpenRef.current = true;
    event.currentTarget.click();
  };

  const handlePopoverPointerEnter = () => {
    if (!canDeviceHover()) {
      return;
    }
    clearCloseTimer();
  };

  const handlePopoverPointerLeave = () => {
    if (!canDeviceHover() || !openedByHoverRef.current) {
      return;
    }
    scheduleHoverClose();
  };

  const handleItemPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    if (!canDeviceHover()) {
      return;
    }
    const item = event.currentTarget;
    if (item instanceof HTMLButtonElement && item.disabled) {
      return;
    }
    const hit = document.elementFromPoint(event.clientX, event.clientY);
    if (!hit || !item.contains(hit)) {
      return;
    }
    if (document.activeElement !== item) {
      item.focus({ preventScroll: true });
    }
  };

  const handleGroupKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const group = groupRef.current;
    const trigger = triggerRef.current;
    if (!group || !trigger) {
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      trigger.focus({ preventScroll: true });
      hidePopover();
      return;
    }

    if (event.key === 'Tab') {
      hidePopover();
      return;
    }

    if (event.key === 'Home' || event.key === 'End') {
      const focusables = getFocusableMenuItems(group);
      if (focusables.length === 0) {
        return;
      }
      event.preventDefault();
      const targetItem = event.key === 'Home' ? focusables[0] : focusables[focusables.length - 1];
      targetItem?.focus({ preventScroll: true });
    }
  };

  const invokerProps = supportsInvokerCommands()
    ? ({ commandfor: menuId, command: 'toggle-popover' } as Record<string, string>)
    : ({ popovertarget: menuId } as Record<string, string>);

  return (
    <div className="ul-options-root">
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        className="btn btn-outline btn-sm ul-options-trigger"
        aria-haspopup="menu"
        aria-expanded="false"
        aria-label={triggerAriaLabel}
        onPointerEnter={handleTriggerPointerEnter}
        onPointerLeave={handleTriggerPointerLeave}
        onPointerDown={handleTriggerPointerDown}
        onClick={handleTriggerClick}
        onKeyDown={handleTriggerKeyDown}
        {...invokerProps}
      >
        <span>{label}</span>
        <svg
          className="ul-options-caret"
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>
      <div
        ref={popoverRef}
        id={menuId}
        className="ul-options-popover"
        onPointerEnter={handlePopoverPointerEnter}
        onPointerLeave={handlePopoverPointerLeave}
        {...({ popover: 'auto' } as Record<string, string>)}
      >
        <div
          ref={groupRef}
          className="ul-options-menu"
          aria-labelledby={triggerId}
          onKeyDown={handleGroupKeyDown}
          {...({ focusgroup: 'menu nomemory' } as Record<string, string>)}
        >
          {items.map((item) => (
            <div key={item.key} className="ul-options-entry">
              {item.dividerBefore ? <hr aria-hidden="true" className="ul-options-sep" /> : null}
              {item.href ? (
                <a
                  href={item.href}
                  target={item.target}
                  rel={item.rel}
                  aria-label={item.ariaLabel}
                  className={`ul-options-item${item.tone === 'danger' ? ' is-danger' : ''}`}
                  onPointerMove={handleItemPointerMove}
                  onClick={() => {
                    hidePopover();
                  }}
                >
                  <span className="ul-options-icon" aria-hidden="true">
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </a>
              ) : (
                <button
                  type="button"
                  disabled={item.disabled}
                  aria-label={item.ariaLabel}
                  className={`ul-options-item${item.tone === 'danger' ? ' is-danger' : ''}`}
                  onPointerMove={handleItemPointerMove}
                  onClick={() => {
                    item.onSelect?.();
                    hidePopover();
                    triggerRef.current?.focus({ preventScroll: true });
                  }}
                >
                  <span className="ul-options-icon" aria-hidden="true">
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
