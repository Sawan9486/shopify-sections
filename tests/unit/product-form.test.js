import { describe, it, expect, beforeEach } from 'vitest';
import {
  findVariant,
  isValueAvailable,
  withVariantParam,
} from '../../themes/witherod/assets/product-form.js';

/** Bud Vase from DEMO_DATA.md: Tall / Shino White is sold out. */
const variants = [
  { id: 1, options: ['Short', 'Rutile Blue'], available: true, price: '$28.00', mediaId: 11 },
  { id: 2, options: ['Short', 'Shino White'], available: true, price: '$28.00', mediaId: 12 },
  { id: 3, options: ['Tall', 'Rutile Blue'], available: true, price: '$34.00', mediaId: null },
  { id: 4, options: ['Tall', 'Shino White'], available: false, price: '$34.00', mediaId: null },
];

describe('variant helpers', () => {
  it('finds the variant for a full set of options', () => {
    expect(findVariant(variants, ['Tall', 'Rutile Blue'])?.id).toBe(3);
    expect(findVariant(variants, ['Huge', 'Rutile Blue'])).toBeUndefined();
  });

  it('marks a value sold out only with the other current choices', () => {
    expect(isValueAvailable(variants, ['Tall', 'Rutile Blue'], 1, 'Shino White')).toBe(false);
    expect(isValueAvailable(variants, ['Short', 'Rutile Blue'], 1, 'Shino White')).toBe(true);
    expect(isValueAvailable(variants, ['Short', 'Shino White'], 0, 'Tall')).toBe(false);
  });

  it('sets ?variant= and keeps other parameters', () => {
    expect(withVariantParam('?view=x', 4)).toBe('?view=x&variant=4');
    expect(withVariantParam('?variant=1', 4)).toBe('?variant=4');
  });
});

describe('<variant-picker>', () => {
  beforeEach(async () => {
    const json = JSON.stringify(variants);
    document.body.innerHTML = `
      <div data-section="s">
        <div data-price>$28.00</div>
        <variant-picker data-form="f" data-add="Add to cart" data-sold-out="Sold out">
          <fieldset>
            <label class="choice"><input type="radio" name="o0" value="Short" data-option-index="0" checked><span class="choice__note" hidden>sold out</span></label>
            <label class="choice"><input type="radio" name="o0" value="Tall" data-option-index="0"><span class="choice__note" hidden>sold out</span></label>
          </fieldset>
          <fieldset>
            <label class="swatch"><input type="radio" name="o1" value="Rutile Blue" data-option-index="1" checked><span class="swatch__note" hidden>sold out</span></label>
            <label class="swatch"><input type="radio" name="o1" value="Shino White" data-option-index="1"><span class="swatch__note" hidden>sold out</span></label>
          </fieldset>
          <script type="application/json" data-variants>${json}</script>
        </variant-picker>
        <form id="f"><input name="id" data-variant-id value="1"><button data-add-button>Add to cart</button></form>
      </div>`;
    await Promise.resolve();
  });

  /** @param {string} value */
  function pick(value) {
    const input = /** @type {HTMLInputElement} */ (
      document.querySelector(`input[value="${value}"]`)
    );
    input.checked = true;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  it('updates the id, price, URL and Add to cart, and marks sold-out values', () => {
    pick('Tall');
    const id = /** @type {HTMLInputElement} */ (document.querySelector('[data-variant-id]'));
    const button = /** @type {HTMLButtonElement} */ (document.querySelector('[data-add-button]'));
    expect(id.value).toBe('3');
    expect(document.querySelector('[data-price]')?.textContent).toBe('$34.00');
    expect(location.search).toContain('variant=3');
    const shino = /** @type {HTMLElement} */ (
      document.querySelector('input[value="Shino White"]')?.closest('label')
    );
    expect(shino.classList.contains('swatch--sold-out')).toBe(true);
    expect(/** @type {HTMLElement} */ (shino.querySelector('.swatch__note')).hidden).toBe(false);

    pick('Shino White');
    expect(id.value).toBe('4');
    expect(button.disabled).toBe(true);
    expect(button.textContent).toBe('Sold out');

    pick('Short');
    expect(id.value).toBe('2');
    expect(button.disabled).toBe(false);
    expect(shino.classList.contains('swatch--sold-out')).toBe(false);
  });
});
