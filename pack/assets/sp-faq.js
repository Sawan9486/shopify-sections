// <sp-faq>: the "Expand all / Collapse all" button. Loaded only when that setting is on, and in
// the theme editor, where it opens the question being edited.
// Opening and closing one question is native <details> and needs none of this.
class SpFaq extends HTMLElement {
  constructor() {
    super();
    /** @type {HTMLDetailsElement[]} */
    this.items = [];
  }

  connectedCallback() {
    this.button = /** @type {HTMLButtonElement | null} */ (this.querySelector('.sp-faq__toggle'));
    this.items = [...this.querySelectorAll('details')];
    this.button?.addEventListener('click', () => this.toggleAll());
    this.items.forEach((item) => item.addEventListener('toggle', () => this.label()));
    this.label();
    // Shopify sends this for the block a merchant selects.
    this.addEventListener('shopify:block:select', (event) => {
      const item = /** @type {HTMLElement} */ (event.target).closest('details');
      if (item) item.open = true;
    });
  }

  allOpen() {
    return this.items.every((item) => item.open);
  }

  toggleAll() {
    const open = !this.allOpen();
    for (const item of this.items) {
      // The browser keeps one <details> open per name, so the name goes while all are open.
      if (item.getAttribute('name')) item.dataset.name = item.getAttribute('name') ?? '';
      if (open) item.removeAttribute('name');
      item.open = open;
    }
    if (!open) {
      for (const item of this.items) {
        if (item.dataset.name) item.setAttribute('name', item.dataset.name);
      }
    }
    this.label();
  }

  label() {
    if (!this.button) return;
    const { expand = '', collapse = '' } = this.button.dataset;
    this.button.textContent = this.allOpen() ? collapse : expand;
  }
}

if (!customElements.get('sp-faq')) customElements.define('sp-faq', SpFaq);
