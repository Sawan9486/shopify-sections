// <sp-sticky-atc>: shows the bar once the main Add to cart button has scrolled away, keeps the
// bar and the main product form on the same variant and quantity, and adds to the cart.

/**
 * @typedef {{ id: number, title: string, options: string[], available: boolean, price: string, image: string | null }} Variant
 */

/**
 * The option controls of a product form area, one group per option, in order: selects named
 * "options[...]" (Dawn's dropdowns) or fieldsets of radio buttons.
 * @param {ParentNode} area
 * @returns {(HTMLSelectElement | HTMLInputElement[])[]}
 */
export function optionGroups(area) {
  /** @type {(HTMLSelectElement | HTMLInputElement[])[]} */
  const groups = [];
  area.querySelectorAll('select[name^="options["], fieldset').forEach((el) => {
    if (el instanceof HTMLSelectElement) groups.push(el);
    else {
      const radios = /** @type {HTMLInputElement[]} */ ([
        ...el.querySelectorAll('input[type="radio"]'),
      ]);
      if (radios.length) groups.push(radios);
    }
  });
  return groups;
}

/**
 * Select a variant's options in the theme's own controls. Returns the last control that changed
 * (its change event tells the theme), or null when the controls don't match the options.
 * @param {(HTMLSelectElement | HTMLInputElement[])[]} groups
 * @param {string[]} options
 * @returns {HTMLElement | null}
 */
export function selectOptions(groups, options) {
  if (groups.length !== options.length) return null;
  /** @type {(HTMLOptionElement | HTMLInputElement | undefined)[]} */
  const wanted = groups.map((group, i) =>
    (group instanceof HTMLSelectElement ? [...group.options] : group).find(
      (choice) => choice.value === options[i],
    ),
  );
  if (wanted.some((choice) => !choice)) return null;
  /** @type {HTMLElement | null} */
  let changed = null;
  wanted.forEach((choice, i) => {
    const group = groups[i];
    if (group instanceof HTMLSelectElement) {
      if (group.value === options[i]) return;
      group.value = options[i];
      changed = group;
    } else if (choice instanceof HTMLInputElement && !choice.checked) {
      choice.checked = true;
      changed = choice;
    }
  });
  return changed;
}

/** Theme editor: the id of the selected section. It outlives the element, which every setting
 * change replaces. */
let selected = '';

class SpStickyAtc extends HTMLElement {
  connectedCallback() {
    /** @param {string} selector */
    const find = (selector) => /** @type {any} */ (this.querySelector(selector));
    this.bar = /** @type {HTMLElement} */ (find('[data-bar]'));
    this.button = /** @type {HTMLButtonElement} */ (find('[data-add]'));
    this.select = /** @type {HTMLSelectElement | null} */ (find('[data-variant-select]'));
    this.status = /** @type {HTMLElement} */ (find('[data-status]'));
    /** @type {Variant | undefined} */
    this.current = undefined;
    /** @type {Variant[]} */
    this.variants = JSON.parse(find('script[data-variants]').textContent);
    this.controller = new AbortController();
    const { signal } = this.controller;
    // One frame after any change, whatever order the theme updates its form in.
    const later = () => requestAnimationFrame(() => this.sync());
    document.addEventListener('change', later, { signal });
    document.addEventListener('input', later, { signal });
    this.select?.addEventListener('change', () => this.changeMain(), { signal });
    this.button.addEventListener('click', () => this.add(), { signal });
    this.bar.addEventListener('focusout', () => setTimeout(() => this.toggle()), { signal });
    document.addEventListener('focusin', (event) => this.uncover(event), { signal });
    ['select', 'deselect'].forEach((name) => {
      document.addEventListener(
        `shopify:section:${name}`,
        (event) => {
          const section = /** @type {HTMLElement} */ (event.target);
          this.forced = name === 'select' && section.contains(this);
          selected = this.forced ? section.id : '';
          this.toggle();
        },
        { signal },
      );
    });
    // The product form's own section was drawn again: watch its new button.
    document.addEventListener('shopify:section:load', later, { signal });
    this.forced = Boolean(document.getElementById(selected)?.contains(this));
    this.watch();
    this.sync();
    this.toggle();
  }

  disconnectedCallback() {
    this.controller?.abort();
    this.visible?.disconnect();
    this.changes?.disconnect();
  }

  /** The main product form: the first match with a submit button (Dawn has a second form). */
  get form() {
    /** @param {Element} form */
    const usable = (form) => form.querySelector('[type="submit"]') && !this.contains(form);
    return /** @type {HTMLFormElement | undefined} */ (
      [...document.querySelectorAll(this.dataset.form || 'form')].find(usable)
    );
  }

  get mainButton() {
    return /** @type {HTMLButtonElement | null | undefined} */ (
      this.form?.querySelector('[type="submit"]')
    );
  }

  /** Watch where the main button is, and whether the theme turns it off. */
  watch() {
    const button = this.mainButton;
    this.watched = button;
    this.visible?.disconnect();
    this.changes?.disconnect();
    if (!button) return;
    // The watched area reaches far below the screen, so a button the shopper hasn't got to yet
    // counts as seen. The only crossing left is past the top, however fast the page moves.
    this.visible = new IntersectionObserver(
      ([entry]) => {
        this.past = !entry.isIntersecting;
        this.toggle();
      },
      { rootMargin: '0px 0px 100000px 0px' },
    );
    this.visible.observe(button);
    this.changes = new MutationObserver(() => this.sync());
    this.changes.observe(button, { attributes: true, attributeFilter: ['disabled'] });
  }

  toggle() {
    // A keyboard user inside the bar keeps it until they leave.
    const inUse = this.bar?.querySelector(':focus-visible');
    this.bar?.toggleAttribute('data-shown', Boolean(this.past || this.forced || inUse));
  }

  /**
   * Scroll a focused element clear of the bar when the browser didn't.
   * @param {FocusEvent} event
   */
  uncover(event) {
    const target = /** @type {HTMLElement} */ (event.target);
    if (!this.bar?.hasAttribute('data-shown') || this.contains(target)) return;
    const over =
      target.getBoundingClientRect().bottom - (window.innerHeight - this.bar.offsetHeight);
    if (over > 0 && !target.closest('dialog') && target.offsetHeight < window.innerHeight / 2) {
      window.scrollBy({ top: over + 8 });
    }
  }

  /** Copy the main form's state into the bar. */
  sync() {
    // Some themes redraw the form: watch the new button.
    if (this.mainButton !== this.watched) this.watch();
    const data = this.form && new FormData(this.form);
    const id = Number(data?.get('id')) || this.current?.id;
    /** @type {Variant | undefined} */
    const variant = this.variants?.find((v) => v.id === id) ?? this.variants?.[0];
    if (!variant || !this.button) return;
    if (variant !== this.current) this.say('');
    this.current = variant;
    this.quantity = Math.max(1, Number(this.quantityInput?.value) || 1);

    if (this.select) this.select.value = String(variant.id);
    const set = (/** @type {string} */ name, /** @type {string} */ text) => {
      const el = /** @type {HTMLElement | null} */ (this.querySelector(name));
      if (el) el.textContent = text;
      return el;
    };
    set('[data-price]', variant.price);
    set('[data-variant-title]', variant.title);
    const count = set('[data-quantity]', `× ${this.quantity}`);
    if (count) count.hidden = this.quantity === 1;
    const image = /** @type {HTMLImageElement | null} */ (this.querySelector('[data-image]'));
    if (image && variant.image && image.src !== variant.image) {
      image.removeAttribute('srcset');
      image.src = variant.image;
    }
    if (this.adding) return;
    // Off while the theme has its own button off, e.g. while it loads the new variant.
    const off = !variant.available || Boolean(this.mainButton?.disabled);
    this.button.disabled = off;
    this.button.ariaDisabled = off ? 'true' : null;
    const { addLabel = '', soldOutLabel = '' } = this.dataset;
    this.button.textContent = variant.available ? addLabel : soldOutLabel;
  }

  /** The quantity field may sit outside the form and point at it with form="...". */
  get quantityInput() {
    return /** @type {HTMLInputElement | null | undefined} */ (
      this.form && [...this.form.elements].find((el) => el.getAttribute('name') === 'quantity')
    );
  }

  /** The bar's picker changed: change the theme's own controls, so everything follows. */
  changeMain() {
    const variant = this.variants?.find((v) => String(v.id) === this.select?.value);
    const { form, select } = this;
    if (!variant || !form || !select) return;
    const area = form.closest('.shopify-section') ?? document;
    const control = selectOptions(optionGroups(area), variant.options);
    if (control) {
      this.keepFocus(control.id);
      control.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    // Controls we don't know: set the form's variant and the address ourselves.
    const input = /** @type {HTMLInputElement | null} */ (form.querySelector('[name="id"]'));
    if (!input) return;
    input.value = String(variant.id);
    input.dispatchEvent(new Event('change', { bubbles: true }));
    const url = new URL(window.location.href);
    url.searchParams.set('variant', String(variant.id));
    window.history.replaceState(window.history.state, '', url);
  }

  /**
   * Dawn puts focus on the changed option once its new HTML arrives, which would scroll the
   * page up and close the bar under the shopper's hand. Bring both back, once.
   * @param {string} id
   */
  keepFocus(id) {
    this.restore?.abort();
    if (!id) return;
    const restore = new AbortController();
    this.restore = restore;
    const top = window.scrollY;
    setTimeout(() => restore.abort(), 5000);
    ['pointerdown', 'keydown', 'wheel'].forEach((name) =>
      window.addEventListener(name, () => restore.abort(), { signal: restore.signal }),
    );
    document.addEventListener(
      'focusin',
      (event) => {
        if (/** @type {HTMLElement} */ (event.target).id !== id) return;
        restore.abort();
        const back = () => window.scrollTo({ top, behavior: 'instant' });
        this.select?.focus({ preventScroll: true });
        back();
        requestAnimationFrame(back);
      },
      { signal: restore.signal },
    );
  }

  /** @param {string} text */
  say(text) {
    if (this.status) this.status.textContent = text;
  }

  async add() {
    const { button, dataset } = this;
    if (!this.current || !button || this.adding) return;
    this.adding = true;
    this.say('');
    button.style.minWidth = `${button.offsetWidth}px`;
    button.textContent = dataset.loadingLabel ?? '';
    button.setAttribute('aria-disabled', 'true');
    try {
      const cart = this.themeCart();
      const ids = (dataset.sections ?? '').split(',').map((id) => id.trim());
      const wanted = cart ? cart.getSectionsToRender().map((/** @type {any} */ s) => s.id) : ids;
      const response = await fetch(`${dataset.addUrl}.js`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          id: this.current.id,
          quantity: this.quantity,
          sections: dataset.after === 'refresh' ? wanted : [],
          sections_url: window.location.pathname,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.status) {
        // Shopify explains a refusal in "description" ("... is already sold out.").
        const text = typeof result.description === 'string' ? result.description : '';
        this.say(text || (response.status === 429 ? dataset.busy : dataset.error) || '');
        return;
      }
      this.dispatchEvent(
        new CustomEvent('section-pack:cart:added', { bubbles: true, detail: { items: [result] } }),
      );
      if (dataset.after !== 'refresh' || !this.refresh(result, cart, ids)) {
        window.location.href = dataset.cartUrl ?? '/cart';
      }
    } catch {
      this.say(dataset.error ?? '');
    } finally {
      this.adding = false;
      button.style.minWidth = '';
      this.sync();
    }
  }

  /** A cart drawer or notification with Dawn's interface (Dawn and themes built on it). */
  themeCart() {
    const cart = /** @type {any} */ (document.querySelector('cart-notification, cart-drawer'));
    return cart?.getSectionsToRender && cart?.renderContents ? cart : null;
  }

  /**
   * Redraw the cart parts of the page. False when there is nothing to redraw.
   * @param {any} result @param {any} cart @param {string[]} ids
   */
  refresh(result, cart, ids) {
    if (cart) {
      cart.setActiveElement?.(this.button);
      cart.classList.remove('is-empty');
      cart.renderContents(result);
      return true;
    }
    let done = false;
    for (const id of ids) {
      const html = result.sections?.[id];
      const target =
        document.getElementById(`shopify-section-${id}`) ?? document.getElementById(id);
      if (!html || !target) continue;
      // Same-origin HTML that Shopify rendered from the theme's own section.
      const parsed = new DOMParser().parseFromString(html, 'text/html');
      const source = parsed.querySelector('.shopify-section') ?? parsed.body;
      target.innerHTML = source.innerHTML;
      done = true;
    }
    if (done) this.say(this.dataset.addedLabel ?? '');
    return done;
  }
}

if (!customElements.get('sp-sticky-atc')) customElements.define('sp-sticky-atc', SpStickyAtc);
