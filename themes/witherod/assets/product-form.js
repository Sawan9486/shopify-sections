// Product page: <variant-picker> keeps the form in step with the option radios.
// On each change it finds the variant for the selected options and updates the hidden
// variant id, the price, ?variant= in the URL (replaceState, no history entry), the gallery
// image, the Add to cart button, and the "sold out" marks on each option value.
// The pure helpers are exported for unit tests.

/**
 * @typedef {{ id: number, options: string[], available: boolean, price: string, mediaId: number | null }} Variant
 */

/**
 * @param {Variant[]} variants
 * @param {string[]} selected - One value per option, in option order
 * @returns {Variant | undefined}
 */
export function findVariant(variants, selected) {
  return variants.find((v) => v.options.every((value, i) => value === selected[i]));
}

/**
 * Whether a value of one option can be bought together with the other current choices.
 * This matches Liquid's product_option_value.available, so server and client agree.
 * @param {Variant[]} variants
 * @param {string[]} selected
 * @param {number} index - Option position
 * @param {string} value
 */
export function isValueAvailable(variants, selected, index, value) {
  const wanted = selected.slice();
  wanted[index] = value;
  const variant = findVariant(variants, wanted);
  return Boolean(variant && variant.available);
}

/**
 * @param {string} search - location.search
 * @param {number} id
 */
export function withVariantParam(search, id) {
  const params = new URLSearchParams(search);
  params.set('variant', String(id));
  return `?${params}`;
}

class VariantPicker extends HTMLElement {
  constructor() {
    super();
    /** @type {Variant[] | undefined} */
    this.variants = undefined;
  }

  connectedCallback() {
    // The element can connect before its children are parsed: wait for them.
    if (this.querySelector('script[data-variants]')) this.init();
    else if (document.readyState === 'loading')
      document.addEventListener('DOMContentLoaded', () => this.init(), { once: true });
    else queueMicrotask(() => this.init());
  }

  init() {
    if (this.variants || !this.isConnected) return;
    const data = this.querySelector('script[data-variants]');
    this.form = /** @type {HTMLFormElement | null} */ (
      document.getElementById(this.dataset.form || '')
    );
    if (!data || !this.form) return;
    // The select for shoppers without JavaScript. The theme editor and DOMParser make it a real
    // field, and the form would then send two variant ids.
    this.form.querySelector('noscript')?.remove();
    this.variants = /** @type {Variant[]} */ (JSON.parse(data.textContent || '[]'));
    this.section = /** @type {HTMLElement} */ (this.closest('[data-section]') || document.body);
    this.addEventListener('change', this);
    this.section.addEventListener('click', this);
  }

  disconnectedCallback() {
    this.removeEventListener('change', this);
    this.section?.removeEventListener('click', this);
    this.variants = undefined;
  }

  /** @param {Event} event */
  handleEvent(event) {
    const target = /** @type {HTMLElement} */ (event.target);
    if (event.type === 'click') {
      const thumb = /** @type {HTMLElement | null} */ (target.closest('[data-gallery-thumb]'));
      if (thumb) this.showMedia(Number(thumb.dataset.galleryThumb));
      return;
    }
    if (target.matches('input[data-option-index]')) this.update();
  }

  /** @returns {string[]} */
  selected() {
    return [...this.querySelectorAll('fieldset')].map((fieldset) => {
      const checked = /** @type {HTMLInputElement | null} */ (
        fieldset.querySelector('input[data-option-index]:checked')
      );
      return checked ? checked.value : '';
    });
  }

  update() {
    const variants = this.variants || [];
    const selected = this.selected();
    const variant = findVariant(variants, selected);
    const form = /** @type {HTMLFormElement} */ (this.form);

    this.querySelectorAll('[data-option-value]').forEach((el) => {
      el.textContent = selected[Number(/** @type {HTMLElement} */ (el).dataset.optionValue)];
    });
    this.querySelectorAll('input[data-option-index]').forEach((el) => {
      const input = /** @type {HTMLInputElement} */ (el);
      const index = Number(input.dataset.optionIndex);
      const soldOut = !isValueAvailable(variants, selected, index, input.value);
      const label = /** @type {HTMLElement} */ (input.closest('label'));
      label.classList.toggle('swatch--sold-out', soldOut && label.classList.contains('swatch'));
      label.classList.toggle('choice--sold-out', soldOut && label.classList.contains('choice'));
      if (soldOut) input.setAttribute('aria-disabled', 'true');
      else input.removeAttribute('aria-disabled');
      const note = /** @type {HTMLElement | null} */ (
        label.querySelector('.swatch__note, .choice__note')
      );
      if (note) note.hidden = !soldOut;
    });

    const idInput = /** @type {HTMLInputElement} */ (form.querySelector('[data-variant-id]'));
    const button = /** @type {HTMLButtonElement} */ (form.querySelector('[data-add-button]'));
    const strings = this.dataset;
    if (!variant) {
      button.disabled = true;
      button.textContent = strings.unavailable || 'Unavailable';
      return;
    }
    idInput.value = String(variant.id);
    button.disabled = !variant.available;
    button.textContent = variant.available
      ? strings.add || 'Add to cart'
      : strings.soldOut || 'Sold out';
    const price = this.section?.querySelector('[data-price]');
    // Same-origin HTML rendered by the price snippet in Liquid, not user input.
    if (price) price.innerHTML = variant.price;
    history.replaceState(history.state, '', withVariantParam(location.search, variant.id));
    if (variant.mediaId) this.showMedia(variant.mediaId);
  }

  /** @param {number} mediaId */
  showMedia(mediaId) {
    const section = this.section;
    if (!section) return;
    const slide = section.querySelector(`[data-media-id="${mediaId}"]`);
    if (!slide) return;
    section.querySelectorAll('.gallery__slide').forEach((el) => {
      el.classList.toggle('is-current', el === slide);
    });
    section.querySelectorAll('[data-gallery-thumb]').forEach((el) => {
      if (Number(/** @type {HTMLElement} */ (el).dataset.galleryThumb) === mediaId)
        el.setAttribute('aria-current', 'true');
      else el.removeAttribute('aria-current');
    });
    // On mobile the slides are a swipe row: bring the variant's image into view.
    const list = slide.parentElement;
    if (list && list.scrollWidth > list.clientWidth) {
      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      list.scrollTo({
        left: /** @type {HTMLElement} */ (slide).offsetLeft - list.offsetLeft,
        behavior: still ? 'auto' : 'smooth',
      });
    }
  }
}

if (!customElements.get('variant-picker')) customElements.define('variant-picker', VariantPicker);
