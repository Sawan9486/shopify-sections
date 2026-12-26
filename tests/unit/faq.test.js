import { beforeEach, describe, expect, it } from 'vitest';
import '../../pack/assets/sp-faq.js';

describe('<sp-faq> expand all', () => {
  beforeEach(() => {
    const box = document.createElement('div');
    box.innerHTML = `<sp-faq>
      <button class="sp-faq__toggle" data-expand="Expand all" data-collapse="Collapse all"></button>
      <details name="g"></details><details name="g"></details></sp-faq>`;
    document.body.replaceChildren(box);
  });

  it('opens all (dropping the one-at-a-time name), then closes all and puts the name back', () => {
    const button = /** @type {HTMLButtonElement} */ (document.querySelector('button'));
    const items = [...document.querySelectorAll('details')];
    expect(button.textContent).toBe('Expand all');
    button.click();
    expect(items.every((d) => d.open && !d.hasAttribute('name'))).toBe(true);
    expect(button.textContent).toBe('Collapse all');
    button.click();
    expect(items.every((d) => !d.open && d.getAttribute('name') === 'g')).toBe(true);
    expect(button.textContent).toBe('Expand all');
  });

  it('theme editor: selecting a question opens it', () => {
    const [, second] = document.querySelectorAll('details');
    second.dispatchEvent(new Event('shopify:block:select', { bubbles: true }));
    expect(second.open).toBe(true);
  });
});
