import { useEffect, useId, useRef, type ReactNode } from 'react';
import { attachFormValidationAccessibility } from '../../utils/formAccessibility.js';

interface ModalDialogProps {
  open: boolean;
  title: string;
  onClose: () => void;
  dialogClassName?: string | undefined;
  children: ReactNode;
}

export function ModalDialog({
  open,
  title,
  onClose,
  dialogClassName,
  children
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    if (open && !dialog.open) {
      dialog.returnValue = '';
      dialog.showModal();
      const autoFocusTarget = dialog.querySelector<HTMLElement>('[data-autofocus]');
      if (autoFocusTarget) {
        autoFocusTarget.focus();
      }
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    const handleNativeClose = () => {
      dialog.returnValue = '';
      onClose();
    };
    dialog.addEventListener('close', handleNativeClose);

    const cleanupValidation = attachFormValidationAccessibility(dialog);

    let cleanupLightDismiss: (() => void) | undefined;
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (event: PointerEvent) => {
        const rect = dialog.getBoundingClientRect();
        return (
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom
        );
      };
      const onPointerDown = (event: PointerEvent) => {
        if (dialog.open) {
          pressedOutside = isOutside(event);
        }
      };
      const onPointerUp = (event: PointerEvent) => {
        if (dialog.open && pressedOutside && isOutside(event)) {
          dialog.close();
        }
        pressedOutside = false;
      };
      dialog.addEventListener('pointerdown', onPointerDown);
      dialog.addEventListener('pointerup', onPointerUp);
      cleanupLightDismiss = () => {
        dialog.removeEventListener('pointerdown', onPointerDown);
        dialog.removeEventListener('pointerup', onPointerUp);
      };
    }

    return () => {
      dialog.removeEventListener('close', handleNativeClose);
      cleanupValidation();
      cleanupLightDismiss?.();
    };
  }, [onClose]);

  const closedByProps = { closedby: 'any' } as Record<string, string>;

  return (
    <dialog
      ref={dialogRef}
      className={dialogClassName ? `modal-dialog ${dialogClassName}` : 'modal-dialog'}
      aria-labelledby={titleId}
      {...closedByProps}
    >
      <div className="dialog-header">
        <h1 id={titleId}>{title}</h1>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => dialogRef.current?.close()}
        >
          Close
        </button>
      </div>
      {children}
    </dialog>
  );
}
