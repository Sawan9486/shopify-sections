// Witherod Kiln demo theme: small shared behaviours. No dependencies.
// - <quantity-stepper>: +/- buttons around a number input, clamped to min/max.
// - Dialogs: [data-dialog-open="<id>"] opens <dialog id="<id>"> with showModal(),
//   focus goes to its [data-dialog-title], Escape/backdrop/[data-dialog-close] close it,
//   and focus returns to the opener.
// - Header: adds .is-scrolled once the page scrolls (a sentinel, no scroll listener) and
//   closes an open nav disclosure on Escape or a click outside it.

class QuantityStepper extends HTMLElement {
  connectedCallback() {
    // The element can connect before its children exist (upgrade during parsing, or
    // innerHTML), so wait for them instead of giving up.
    if (this.querySelector('input')) this.init();
    else if (document.readyState === 'loading')
      document.addEventListener('DOMContentLoaded', () => this.init(), { once: true });
    else queueMicrotask(() => this.init());
  }

  init() {
    if (this.input || !this.isConnected) return;
    this.input = /** @type {HTMLInputElement | null} */ (this.querySelector('input'));
    if (!this.input) return;
    this.addEventListener('click', this);
    this.input.addEventListener('change', this);
    // Re-check the buttons when the input is enabled, disabled or gets new limits.
    this.observer = new MutationObserver(() => this.update());
    this.observer.observe(this.input, {
      attributes: true,
      attributeFilter: ['disabled', 'min', 'max'],
    });
    this.update();
  }

  disconnectedCallback() {
    this.observer?.disconnect();
    this.removeEventListener('click', this);
    this.input?.removeEventListener('change', this);
    this.input = null;
  }

  /** @param {Event} event */
  handleEvent(event) {
    const input = this.input;
    if (!input) return;
    if (event.type === 'click') {
      const button = /** @type {HTMLElement} */ (event.target).closest('button[data-step]');
      if (!button || /** @type {HTMLButtonElement} */ (button).disabled) return;
      const step = Number(button.getAttribute('data-step'));
      input.value = String(this.clamp(Number(input.value || 0) + step));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    input.value = String(this.clamp(Number(input.value || 0)));
    this.update();
  }

  /** @param {number} value */
  clamp(value) {
    const input = /** @type {HTMLInputElement} */ (this.input);
    const min = input.min === '' ? 1 : Number(input.min);
    const max = input.max === '' ? Infinity : Number(input.max);
    return Math.min(max, Math.max(min, Number.isFinite(value) ? Math.round(value) : min));
  }

  update() {
    const input = /** @type {HTMLInputElement} */ (this.input);
    const value = Number(input.value);
    // A disabled input keeps both buttons off; otherwise a button is off at its limit.
    this.querySelectorAll('button[data-step]').forEach((el) => {
      const button = /** @type {HTMLButtonElement} */ (el);
      const step = Number(button.dataset.step);
      button.disabled = input.disabled || this.clamp(value + step) === value;
    });
  }
}

if (!customElements.get('quantity-stepper'))
  customElements.define('quantity-stepper', QuantityStepper);

/** @type {WeakMap<HTMLDialogElement, HTMLElement>} */
const openers = new WeakMap();

/**
 * Lock page scroll under a modal dialog without moving the page or leaving a strip.
 * `overflow: hidden` on <html> removes a classic scrollbar, so the page would widen by
 * its width; padding the body by that same width keeps every line where it was, and the
 * backdrop then covers the whole viewport. Overlay scrollbars measure 0, so nothing moves.
 * (`scrollbar-gutter: stable` was tried first: it keeps the width but the gutter stays
 * outside the backdrop as a pale strip.)
 * @param {boolean} on
 */
function lockScroll(on) {
  const root = document.documentElement;
  if (on) {
    const gap = window.innerWidth - root.clientWidth;
    root.style.setProperty('--scroll-lock-gap', `${gap}px`);
    root.classList.add('is-scroll-locked');
  } else if (!document.querySelector('dialog[open][data-scroll-lock]')) {
    root.classList.remove('is-scroll-locked');
    root.style.removeProperty('--scroll-lock-gap');
  }
}

document.addEventListener('click', (event) => {
  const target = /** @type {HTMLElement} */ (event.target);
  const opener = /** @type {HTMLElement | null} */ (target.closest('[data-dialog-open]'));
  if (opener) {
    const dialog = document.getElementById(opener.dataset.dialogOpen || '');
    if (!(dialog instanceof HTMLDialogElement)) return;
    event.preventDefault();
    openers.set(dialog, opener);
    if (dialog.hasAttribute('data-scroll-lock')) lockScroll(true);
    dialog.showModal();
    const title = /** @type {HTMLElement | null} */ (dialog.querySelector('[data-dialog-title]'));
    title?.focus();
    return;
  }
  const dialog = target.closest('dialog');
  if (!dialog) return;
  // A click on the dialog element itself (not its content) is a click on the backdrop.
  if (target === dialog || target.closest('[data-dialog-close]')) dialog.close();
});

document.addEventListener(
  'close',
  (event) => {
    const dialog = /** @type {HTMLDialogElement} */ (event.target);
    if (!(dialog instanceof HTMLDialogElement)) return;
    lockScroll(false);
    openers.get(dialog)?.focus();
    openers.delete(dialog);
  },
  true,
);

const header = document.querySelector('[data-header]');
const sentinel = document.querySelector('[data-header-sentinel]');
if (header && sentinel && 'IntersectionObserver' in window) {
  new IntersectionObserver(([entry]) => {
    header.classList.toggle('is-scrolled', !entry.isIntersecting);
  }).observe(sentinel);
}

// "Next kiln opening": the page may be cached or left open, so the date moves on here too. Each
// [data-kiln] holds the openings still to come as [unix seconds, "Fri 8 Jan"].
/** @type {number | undefined} */
let kilnTimer;
function showNextKiln() {
  clearTimeout(kilnTimer);
  let wait = Infinity;
  document.querySelectorAll('[data-kiln]').forEach((el) => {
    const line = /** @type {HTMLElement} */ (el);
    /** @type {[number, string][]} */
    const dates = JSON.parse(line.dataset.kiln || '[]');
    const next = dates.find(([time]) => time * 1000 > Date.now());
    line.hidden = !next;
    const slot = line.querySelector('span');
    if (!next || !slot) return;
    if (slot.textContent !== next[1]) slot.textContent = next[1];
    wait = Math.min(wait, next[0] * 1000 - Date.now());
  });
  // An hour at most: timers longer than 24 days fire at once.
  if (wait < Infinity) kilnTimer = window.setTimeout(showNextKiln, Math.min(wait, 3600000));
}
showNextKiln();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) showNextKiln();
});

/** @param {Element | null} [except] */
function closeDisclosures(except) {
  document.querySelectorAll('details[data-disclosure][open]').forEach((d) => {
    if (d !== except) d.removeAttribute('open');
  });
}

document.addEventListener('click', (event) => {
  closeDisclosures(/** @type {HTMLElement} */ (event.target).closest('details[data-disclosure]'));
});

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  const open = document.querySelector('details[data-disclosure][open]');
  if (!open) return;
  open.removeAttribute('open');
  /** @type {HTMLElement | null} */ (open.querySelector('summary'))?.focus();
});
