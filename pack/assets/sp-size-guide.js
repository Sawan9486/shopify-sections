// <sp-size-guide>: opens the size table in a native <dialog> and converts cm and ml.
// Any [data-size-guide-open] on the page opens it, wherever the theme put it.

const CM_PER_INCH = 2.54;
const ML_PER_FL_OZ = 29.5735;
const STORAGE_KEY = 'sp-size-guide:unit';

/** @type {Record<string, string>} */
const IMPERIAL = { cm: 'in', ml: 'fl oz' };

/**
 * A stored metric value as text in the chosen system: inches to one decimal, fl oz whole.
 * Anything that isn't a number comes back as it is.
 * @param {string} value
 * @param {string} from 'cm' or 'ml'
 * @param {string} system 'metric' or 'imperial'
 */
export function convert(value, from, system) {
  const n = Number(value);
  if (system !== 'imperial' || !IMPERIAL[from] || value.trim() === '' || Number.isNaN(n)) {
    return value;
  }
  if (from === 'ml') return String(Math.round(n / ML_PER_FL_OZ));
  return (Math.round((n / CM_PER_INCH) * 10) / 10).toFixed(1);
}

/** @param {string} from @param {string} system */
export function unitName(from, system) {
  return (system === 'imperial' && IMPERIAL[from]) || from;
}

/** Theme editor: the id of the selected section. It outlives the element, which every setting
 * change replaces. */
let selected = '';

class SpSizeGuide extends HTMLElement {
  get dialog() {
    return /** @type {HTMLDialogElement} */ (this.querySelector('dialog'));
  }

  get scroller() {
    return /** @type {HTMLElement} */ (this.querySelector('.sp-size-guide__scroller'));
  }

  markMore() {
    const { scrollWidth, clientWidth, scrollLeft } = this.scroller;
    // Math.abs: scrollLeft counts down from 0 in right-to-left languages.
    const more = scrollWidth - clientWidth - Math.abs(scrollLeft) > 1;
    this.scroller.parentElement?.toggleAttribute('data-more', more);
  }

  connectedCallback() {
    this.onOpen = (/** @type {MouseEvent} */ event) => {
      const target = /** @type {HTMLElement} */ (event.target);
      const opener = /** @type {HTMLElement | null} */ (target.closest('[data-size-guide-open]'));
      if (!opener) return;
      event.preventDefault();
      this.open(opener);
    };
    document.addEventListener('click', this.onOpen);
    this.dialog.addEventListener('click', (event) => {
      const target = /** @type {HTMLElement} */ (event.target);
      // The panel fills the dialog, so a click on the dialog itself is on the backdrop.
      if (target === this.dialog || target.closest('[data-size-guide-close]')) this.dialog.close();
    });
    this.dialog.addEventListener('close', () => this.closed());
    this.addEventListener('change', (event) => {
      this.setUnit(/** @type {HTMLInputElement} */ (event.target).value, true);
    });
    // Show that a table is wider than the dialog, until its last column is in view.
    const { scroller } = this;
    this.watcher = new ResizeObserver(() => this.markMore());
    this.watcher.observe(scroller);
    this.watcher.observe(/** @type {Element} */ (scroller.firstElementChild));
    scroller.addEventListener('scroll', () => this.markMore(), { passive: true });
    this.setUnit(this.storedUnit() ?? this.dataset.defaultUnit ?? 'metric');
    // Theme editor: show the guide while its section is selected.
    this.onEditor = (/** @type {Event} */ event) => {
      const section = /** @type {HTMLElement} */ (event.target);
      if (!section.contains(this)) return;
      const select = event.type === 'shopify:section:select';
      selected = select ? section.id : '';
      if (select) this.open(null);
      else this.dialog.close();
    };
    document.addEventListener('shopify:section:select', this.onEditor);
    document.addEventListener('shopify:section:deselect', this.onEditor);
    if (document.getElementById(selected)?.contains(this)) this.open(null);
  }

  disconnectedCallback() {
    this.watcher?.disconnect();
    if (this.onOpen) document.removeEventListener('click', this.onOpen);
    if (this.onEditor) {
      document.removeEventListener('shopify:section:select', this.onEditor);
      document.removeEventListener('shopify:section:deselect', this.onEditor);
    }
    if (this.dialog.open) this.closed();
  }

  /** @param {HTMLElement | null} opener */
  open(opener) {
    if (this.dialog.open) return;
    this.opener = opener;
    // Lock the page behind it. Taking the scrollbar away would widen the page, so the body
    // gets that width as padding and nothing moves.
    const root = document.documentElement;
    const gap = window.innerWidth - root.clientWidth;
    this.saved = [root.style.overflow, document.body.style.paddingInlineEnd];
    if (gap > 0) {
      const own = parseFloat(getComputedStyle(document.body).paddingInlineEnd) || 0;
      document.body.style.paddingInlineEnd = `${own + gap}px`;
    }
    root.style.overflow = 'hidden';
    // Without an opener it is the theme editor asking. The dialog is inert for a moment there, so
    // it takes no focus: the merchant may be typing in a setting.
    this.dialog.inert = !opener;
    this.dialog.showModal();
    this.dialog.inert = false;
    if (opener) /** @type {HTMLElement | null} */ (this.dialog.querySelector('h2'))?.focus();
  }

  closed() {
    if (this.saved) {
      [document.documentElement.style.overflow, document.body.style.paddingInlineEnd] = this.saved;
      this.saved = undefined;
    }
    // Safari doesn't focus a clicked button, so the browser's own return isn't enough.
    this.opener?.focus();
    this.opener = null;
  }

  storedUnit() {
    try {
      const unit = localStorage.getItem(STORAGE_KEY);
      return unit === 'metric' || unit === 'imperial' ? unit : null;
    } catch {
      return null;
    }
  }

  /** @param {string} system @param {boolean} [remember] */
  setUnit(system, remember = false) {
    this.querySelectorAll('input[type="radio"]').forEach((el) => {
      const radio = /** @type {HTMLInputElement} */ (el);
      radio.checked = radio.value === system;
    });
    this.querySelectorAll('[data-value]').forEach((el) => {
      const { value = '', in: from = '' } = /** @type {HTMLElement} */ (el).dataset;
      el.textContent = convert(value, from, system);
    });
    this.querySelectorAll('[data-unit]').forEach((el) => {
      el.textContent = unitName(/** @type {HTMLElement} */ (el).dataset.unit ?? '', system);
    });
    if (!remember) return;
    try {
      localStorage.setItem(STORAGE_KEY, system);
    } catch {
      // Storage is blocked: the choice lasts until the next page.
    }
  }
}

if (!customElements.get('sp-size-guide')) customElements.define('sp-size-guide', SpSizeGuide);
