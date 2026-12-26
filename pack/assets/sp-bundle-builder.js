// <sp-bundle-builder>: pick N pieces, add them to the cart in one request.

/**
 * @typedef {{ id: number, title: string, available: boolean, price: number, stock: number, image: string | null }} Variant
 * @typedef {{ handle: string, title: string, variants: Variant[] }} Product
 * @typedef {{ handle: string, id: number }} Pick
 * @typedef {{ size: number, duplicates: boolean }} Rules
 */

/** @param {Product[]} products @param {Pick} pick */
export function lookUp(products, pick) {
  const product = products.find((p) => p.handle === pick.handle);
  return { product, variant: product?.variants.find((v) => v.id === pick.id) };
}

/** @param {Pick[]} picks @param {number} id */
export const countOf = (picks, id) => picks.filter((p) => p.id === id).length;

/**
 * May this piece be picked now?
 * @param {Product[]} products @param {Pick[]} picks @param {Pick} pick @param {Rules} rules
 */
export function canPick(products, picks, pick, rules) {
  const { variant } = lookUp(products, pick);
  if (!variant?.available || picks.length >= rules.size) return false;
  if (!rules.duplicates && picks.some((p) => p.handle === pick.handle)) return false;
  return countOf(picks, pick.id) < variant.stock;
}

/**
 * Without duplicates, a picked product follows its variant picker.
 * @param {Product[]} products @param {Pick[]} picks @param {Pick} pick
 */
export function changeVariant(products, picks, pick) {
  if (!lookUp(products, pick).variant?.available) return picks;
  return picks.map((p) => (p.handle === pick.handle ? pick : p));
}

/**
 * Split off the picks that can no longer be bought.
 * @param {Pick[]} picks @param {Map<number, number>} left
 * @returns {{ kept: Pick[], lost: Pick[] }}
 */
export function dropSoldOut(picks, left) {
  const room = new Map(left);
  /** @type {Pick[]} */ const kept = [];
  /** @type {Pick[]} */ const lost = [];
  for (const pick of picks) {
    const n = room.get(pick.id) ?? Infinity;
    room.set(pick.id, n - 1);
    (n > 0 ? kept : lost).push(pick);
  }
  return { kept, lost };
}

/**
 * Cents. The saving is rounded per piece and only counts once the bundle is full.
 * @param {Product[]} products @param {Pick[]} picks @param {number} percent @param {number} size
 */
export function totals(products, picks, percent, size) {
  const prices = picks.map((p) => lookUp(products, p).variant?.price ?? 0);
  const subtotal = prices.reduce((sum, price) => sum + price, 0);
  const saving =
    picks.length === size
      ? prices.reduce((sum, price) => sum + Math.round((price * percent) / 100), 0)
      : 0;
  return { subtotal, saving, total: subtotal - saving };
}

/**
 * One cart line per variant.
 * @param {Pick[]} picks @param {string} bundleId
 */
export function cartItems(picks, bundleId) {
  return [...new Set(picks.map((p) => p.id))].map((id) => ({
    id,
    quantity: countOf(picks, id),
    properties: { _bundle_id: bundleId },
  }));
}

class SpBundleBuilder extends HTMLElement {
  connectedCallback() {
    /** @type {Pick[]} */
    this.picks = [];
    /** @type {Product[]} */
    this.products = JSON.parse(this.$('script[data-products]')?.textContent ?? '[]');
    this.rules = { size: Number(this.dataset.size), duplicates: 'duplicates' in this.dataset };
    this.addEventListener('click', this);
    this.addEventListener('change', this);
    this.draw();
  }

  disconnectedCallback() {
    this.removeEventListener('click', this);
    this.removeEventListener('change', this);
  }

  /** @param {string} selector @param {ParentNode} [root] @returns {any} */
  $(selector, root = this) {
    return root.querySelector(selector);
  }

  /** The pick a product card stands for now. @param {HTMLElement} card @returns {Pick} */
  pickOf(card) {
    const handle = card.dataset.product ?? '';
    const chosen = Number(this.$('[data-variant]', card)?.value);
    const first = this.products
      ?.find((p) => p.handle === handle)
      ?.variants.find((v) => v.available);
    return { handle, id: chosen || (first?.id ?? 0) };
  }

  /** @param {Event} event */
  handleEvent(event) {
    const target = /** @type {HTMLElement} */ (event.target);
    const { picks = [], products = [], rules } = this;
    if (!rules || this.busy) return;
    const card = /** @type {HTMLElement | null} */ (target.closest('[data-product]'));
    if (event.type === 'change') {
      if (!card || !target.matches('[data-variant]')) return;
      if (!rules.duplicates) this.picks = changeVariant(products, picks, this.pickOf(card));
      this.draw();
      return;
    }
    const button = target.closest('button');
    if (!button || button.disabled) return;
    if (button.matches('[data-expand]')) {
      button.setAttribute('aria-expanded', String(button.ariaExpanded !== 'true'));
      return;
    }
    if (button.matches('[data-add]')) {
      this.add();
      return;
    }
    this.say('');
    if (button.matches('[data-remove]')) {
      this.picks = picks.filter((_, i) => i !== Number(button.dataset.index));
      this.draw();
      this.$('.sp-bundle__count')?.focus();
      return;
    }
    if (!card) return;
    const pick = this.pickOf(card);
    const picked = picks.some((p) => p.handle === pick.handle);
    if (button.matches('[data-less]')) {
      const last = picks.map((p) => p.id).lastIndexOf(pick.id);
      this.picks = picks.filter((_, i) => i !== last);
    } else if (button.matches('[data-toggle]') && picked) {
      this.picks = picks.filter((p) => p.handle !== pick.handle);
    } else if (canPick(products, picks, pick, rules)) {
      this.picks = [...picks, pick];
    }
    this.draw();
  }

  /** @param {number} cents */
  money(cents) {
    const lang = document.documentElement.lang || 'en';
    const currency = this.dataset.currency || 'USD';
    const text = new Intl.NumberFormat(lang, { style: 'currency', currency }).format(cents / 100);
    return 'withCode' in this.dataset ? `${text} ${currency}` : text;
  }

  /** @param {string} text */
  say(text) {
    const status = this.$('[data-status]');
    if (status) status.textContent = text;
  }

  /** @param {Pick} pick */
  nameOf(pick) {
    const { product, variant } = lookUp(this.products ?? [], pick);
    return [product?.title, variant?.title].filter(Boolean).join(', ');
  }

  draw() {
    const { picks = [], products = [], rules, dataset } = this;
    if (!rules) return;
    const full = picks.length === rules.size;
    this.querySelectorAll('[data-product]').forEach((el) => {
      const card = /** @type {HTMLElement} */ (el);
      const pick = this.pickOf(card);
      const { variant } = lookUp(products, pick);
      const allowed = canPick(products, picks, pick, rules);
      if (variant) this.$('[data-price]', card).textContent = this.money(variant.price);
      const toggle = this.$('[data-toggle]', card);
      if (toggle) {
        const picked = picks.some((p) => p.handle === pick.handle);
        toggle.setAttribute('aria-pressed', String(picked));
        toggle.disabled = !picked && !allowed;
      } else {
        const count = countOf(picks, pick.id);
        this.$('[data-number]', card).textContent = String(count);
        this.$('[data-less]', card).disabled = count === 0;
        this.$('[data-more]', card).disabled = !allowed;
      }
    });

    const count = (dataset.countText ?? '').replace('[picked]', String(picks.length));
    const live = this.$('[data-count]');
    if (live && live.textContent !== count) live.textContent = count;
    this.querySelectorAll('[data-slot]').forEach((slot, i) => this.drawSlot(slot, picks[i], i));
    this.$('[data-tray]')?.toggleAttribute('data-full', full);

    const sums = totals(products, picks, Number(dataset.percent), rules.size);
    for (const [name, cents] of Object.entries(sums)) {
      const el = this.$(`[data-${name}]`);
      if (el) el.textContent = this.money(cents);
    }
    const add = this.$('[data-add]');
    if (add) add.disabled = !full;
  }

  /** @param {Element} slot @param {Pick | undefined} pick @param {number} index */
  drawSlot(slot, pick, index) {
    const empty = this.$('[data-empty]', slot);
    slot.querySelectorAll(':scope > :not([data-empty])').forEach((el) => el.remove());
    empty.hidden = Boolean(pick);
    slot.toggleAttribute('data-picked', Boolean(pick));
    if (!pick) return;
    const { product, variant } = lookUp(this.products ?? [], pick);
    const filled = this.$('template[data-filled]').content.cloneNode(true);
    const image = this.$('[data-slot-image]', filled);
    if (variant?.image) image.src = variant.image;
    else image.remove();
    this.$('[data-slot-title]', filled).textContent = product?.title ?? '';
    this.$('[data-slot-variant]', filled).textContent = variant?.title ?? '';
    this.$('[data-slot-price]', filled).textContent = this.money(variant?.price ?? 0);
    const remove = this.$('[data-remove]', filled);
    remove.dataset.index = String(index);
    remove.setAttribute(
      'aria-label',
      (this.dataset.removeText ?? '').replace('[title]', this.nameOf(pick)),
    );
    slot.append(filled);
  }

  /** @param {string} url @param {object} [body] */
  async request(url, body) {
    const response = await fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: body && JSON.stringify(body),
    });
    return { ok: response.ok, data: await response.json().catch(() => ({})) };
  }

  async add() {
    const { picks = [], dataset } = this;
    const button = this.$('[data-add]');
    if (this.busy || picks.length !== this.rules?.size) return;
    this.busy = true;
    this.say('');
    const label = button.textContent;
    button.style.minWidth = `${button.offsetWidth}px`;
    button.textContent = dataset.loadingText;
    button.setAttribute('aria-disabled', 'true');
    const bundleId = `${Date.now()}-${Math.random()}`;
    try {
      const cart = this.themeCart();
      const wanted = cart
        ? cart.getSectionsToRender().map((/** @type {any} */ s) => s.id)
        : (dataset.sections ?? '').split(',').map((id) => id.trim());
      const { ok, data } = await this.request(`${dataset.addUrl}.js`, {
        items: cartItems(picks, bundleId),
        // Shopify takes five at most.
        sections: dataset.after === 'refresh' ? wanted.slice(0, 5) : [],
        sections_url: window.location.pathname,
      });
      // The docs say Shopify may add fewer pieces than asked, so count them.
      const added = (data.items ?? []).reduce(
        (/** @type {number} */ n, /** @type {any} */ item) => n + item.quantity,
        0,
      );
      if (!ok || added < picks.length) {
        await this.recover(bundleId, typeof data.description === 'string' ? data.description : '');
        return;
      }
      this.dispatchEvent(
        new CustomEvent('section-pack:cart:added', {
          bubbles: true,
          detail: { items: data.items },
        }),
      );
      if (dataset.after !== 'refresh' || !this.refresh(data, cart, wanted)) {
        window.location.href = dataset.cartUrl ?? '/cart';
        return;
      }
      await this.confirm(bundleId);
      this.picks = [];
    } catch {
      await this.recover(bundleId, '').catch(() => this.say(dataset.errorText ?? ''));
    } finally {
      this.busy = false;
      button.textContent = label;
      button.style.minWidth = '';
      button.removeAttribute('aria-disabled');
      this.draw();
    }
  }

  /** Say what the cart really took off, not what the tray estimated. @param {string} bundleId */
  async confirm(bundleId) {
    const { data } = await this.request(`${this.dataset.cartUrl}.js`);
    const off = (data.items ?? [])
      .filter((/** @type {any} */ line) => line.properties?._bundle_id === bundleId)
      .reduce((/** @type {number} */ n, /** @type {any} */ line) => n + line.total_discount, 0);
    const { addedText = '', addedPlainText = '' } = this.dataset;
    this.say(off > 0 ? addedText.replace('[discount]', this.money(off)) : addedPlainText);
  }

  /**
   * The add failed or fell short. On a real store (24 Dec 2026) one sold-out item makes Shopify
   * refuse them all, but asking for more than is left answers 422 and still adds what fits.
   * So: take back whatever got in, find out what is gone, keep the rest, say how many to pick.
   * @param {string} bundleId @param {string} reason Shopify's own words
   */
  async recover(bundleId, reason) {
    const { picks = [], products = [], dataset, rules } = this;
    const { data: cart } = await this.request(`${dataset.cartUrl}.js`);
    /** @type {Map<number, number>} */
    const left = new Map();
    for (const line of cart.items ?? []) {
      if (line.properties?._bundle_id !== bundleId) continue;
      // Fewer than asked got in: that is all there is.
      const asked = countOf(picks, line.variant_id);
      if (line.quantity < asked) left.set(line.variant_id, line.quantity);
      await this.request(`${dataset.changeUrl}.js`, { id: line.key, quantity: 0 });
    }
    const root = (dataset.rootUrl ?? '/').replace(/\/$/, '');
    for (const handle of new Set(picks.map((p) => p.handle))) {
      const { ok, data } = await this.request(`${root}/products/${handle}.js`);
      const product = products.find((p) => p.handle === handle);
      if (!ok || !product) continue;
      for (const variant of product.variants) {
        const now = data.variants?.find((/** @type {any} */ v) => v.id === variant.id);
        if (now?.available) continue;
        variant.available = false;
        left.set(variant.id, 0);
      }
    }
    for (const [id, n] of left) {
      const variant = products.flatMap((p) => p.variants).find((v) => v.id === id);
      if (variant) variant.stock = Math.min(variant.stock, n);
      const option = this.$(`[data-variant] option[value="${id}"]`);
      if (n > 0 || !option || option.disabled) continue;
      option.disabled = true;
      option.textContent = `${option.textContent.trim()} ${dataset.suffixText}`;
      const next = [...option.parentElement.options].find((o) => !o.disabled);
      if (option.selected && next) next.selected = true;
    }
    const { kept, lost } = dropSoldOut(picks, left);
    this.picks = kept;
    if (!lost.length) {
      this.say(reason || dataset.errorText || '');
      return;
    }
    const names = [...new Set(lost.map((pick) => this.nameOf(pick)))].join('; ');
    this.say(
      (dataset.soldOutText ?? '')
        .replace('[title]', names)
        .replace('[count]', String((rules?.size ?? 0) - kept.length)),
    );
  }

  /** A cart drawer or notification with Dawn's interface (Dawn and themes built on it). */
  themeCart() {
    const cart = /** @type {any} */ (document.querySelector('cart-notification, cart-drawer'));
    return cart?.getSectionsToRender && cart?.renderContents ? cart : null;
  }

  /** False when there is nothing to redraw. @param {any} data @param {any} cart @param {string[]} ids */
  refresh(data, cart, ids) {
    if (cart) {
      cart.setActiveElement?.(this.$('[data-add]'));
      cart.classList.remove('is-empty');
      // Dawn's notification shows one line and looks it up by key.
      cart.renderContents({ ...data.items[0], sections: data.sections });
      return true;
    }
    let done = false;
    for (const id of ids) {
      const html = data.sections?.[id];
      const target =
        document.getElementById(`shopify-section-${id}`) ?? document.getElementById(id);
      if (!html || !target) continue;
      // Same-origin HTML that Shopify rendered from the theme's own section.
      const parsed = new DOMParser().parseFromString(html, 'text/html');
      target.innerHTML = (parsed.querySelector('.shopify-section') ?? parsed.body).innerHTML;
      done = true;
    }
    return done;
  }
}

if (!customElements.get('sp-bundle-builder'))
  customElements.define('sp-bundle-builder', SpBundleBuilder);
