function isFormField(el: EventTarget | null): el is HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement {
  return (
    el instanceof HTMLInputElement ||
    el instanceof HTMLSelectElement ||
    el instanceof HTMLTextAreaElement
  );
}

function getSpokenErrorText(node: HTMLElement): string {
  const clone = node.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('[aria-hidden="true"]').forEach((child) => child.remove());
  clone.querySelectorAll('[role="img"][aria-label]').forEach((img) => {
    const label = img.getAttribute('aria-label') ?? '';
    img.replaceWith(`${label}: `);
  });
  return (clone.textContent ?? '').replace(/\s+/g, ' ').trim();
}

function syncDescribedByError(field: HTMLElement, showError: boolean): void {
  const errorId = field.dataset.error;
  if (!errorId) {
    return;
  }
  const existing = (field.getAttribute('aria-describedby') ?? '')
    .split(/\s+/)
    .filter((id) => id.length > 0 && id !== errorId);
  if (showError) {
    existing.push(errorId);
  }
  if (existing.length > 0) {
    field.setAttribute('aria-describedby', existing.join(' '));
  } else {
    field.removeAttribute('aria-describedby');
  }
}

export function attachFormValidationAccessibility(root: HTMLElement): () => void {
  const supportsUserInvalid = typeof CSS !== 'undefined' && CSS.supports('selector(:user-invalid)');
  const flagged = new WeakSet<HTMLElement>();
  const announced = new WeakSet<HTMLElement>();
  const fallbackInteraction = new WeakMap<HTMLElement, { edited: boolean; blurred: boolean }>();

  const announcer = document.createElement('div');
  announcer.setAttribute('aria-live', 'polite');
  announcer.className = 'visually-hidden';
  document.body.append(announcer);

  let announceTimer: number | undefined;
  let announcedField: HTMLElement | null = null;

  const announceFieldError = (field: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement) => {
    const errorId = field.dataset.error;
    if (!errorId) {
      return;
    }
    const errorNode = document.getElementById(errorId);
    if (!errorNode) {
      return;
    }
    const labelText = field.labels?.[0] ? `${getSpokenErrorText(field.labels[0])}: ` : '';
    window.clearTimeout(announceTimer);
    announcer.textContent = '';
    announcedField = field;
    announceTimer = window.setTimeout(() => {
      announcer.textContent = labelText + getSpokenErrorText(errorNode);
    }, 500);
  };

  const syncField = (field: HTMLElement, announce = false) => {
    if (!isFormField(field)) {
      return;
    }

    let isInvalid = false;
    if (supportsUserInvalid) {
      isInvalid = field.matches(':user-invalid');
    } else {
      const state = fallbackInteraction.get(field);
      const isValid = field.validity.valid;
      const shouldShow = Boolean(state?.edited && state?.blurred);
      field.classList.toggle('user-invalid-fallback', shouldShow && !isValid);
      field.classList.toggle('user-valid-fallback', shouldShow && isValid);
      isInvalid = shouldShow && !isValid;
    }

    if (isInvalid) {
      if (announce && !announced.has(field)) {
        announceFieldError(field);
        announced.add(field);
      }
      field.setAttribute('aria-invalid', 'true');
      syncDescribedByError(field, true);
      flagged.add(field);
    } else if (flagged.has(field) || field.getAttribute('aria-invalid') !== 'true') {
      field.setAttribute('aria-invalid', 'false');
      syncDescribedByError(field, false);
      flagged.delete(field);
      announced.delete(field);
      if (announcedField === field) {
        window.clearTimeout(announceTimer);
        announcer.textContent = '';
      }
    }
  };

  root.querySelectorAll('input, select, textarea').forEach((el) => {
    if (isFormField(el)) {
      el.setAttribute('aria-invalid', 'false');
    }
  });

  const onBlur = (e: Event) => {
    if (!isFormField(e.target)) {
      return;
    }
    if (!supportsUserInvalid) {
      const state = fallbackInteraction.get(e.target) ?? { edited: false, blurred: false };
      state.blurred = true;
      fallbackInteraction.set(e.target, state);
    }
    syncField(e.target, true);
  };

  const onInput = (e: Event) => {
    if (!isFormField(e.target)) {
      return;
    }
    if (!supportsUserInvalid) {
      const state = fallbackInteraction.get(e.target) ?? { edited: false, blurred: false };
      state.edited = true;
      fallbackInteraction.set(e.target, state);
    }
    if (e.target.hasAttribute('aria-invalid')) {
      syncField(e.target, false);
    }
  };

  const onChange = (e: Event) => {
    if (!isFormField(e.target)) {
      return;
    }
    if (!supportsUserInvalid) {
      fallbackInteraction.set(e.target, { edited: true, blurred: true });
    }
    syncField(e.target, true);
  };

  const onInvalid = (e: Event) => {
    if (!isFormField(e.target)) {
      return;
    }
    if (!supportsUserInvalid) {
      fallbackInteraction.set(e.target, { edited: true, blurred: true });
    }
    announced.add(e.target);
    syncField(e.target, false);
  };

  root.addEventListener('blur', onBlur, true);
  root.addEventListener('input', onInput);
  root.addEventListener('change', onChange, true);
  root.addEventListener('invalid', onInvalid, true);

  return () => {
    window.clearTimeout(announceTimer);
    root.removeEventListener('blur', onBlur, true);
    root.removeEventListener('input', onInput);
    root.removeEventListener('change', onChange, true);
    root.removeEventListener('invalid', onInvalid, true);
    announcer.remove();
  };
}
