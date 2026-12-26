// <quantity-stepper> from the demo theme's theme.js: buttons follow the limits, and a
// disabled input keeps both buttons off.
import { beforeAll, describe, expect, it } from 'vitest';

const tick = () => new Promise((r) => setTimeout(r, 0));

beforeAll(async () => {
  await import('../../themes/witherod/assets/theme.js');
});

/**
 * @param {{ value?: number, max?: number, disabled?: boolean }} [opts]
 */
async function mount({ value = 1, max, disabled = false } = {}) {
  document.body.innerHTML = `
    <quantity-stepper>
      <button type="button" data-step="-1">-</button>
      <input type="number" value="${value}" min="1" ${max ? `max="${max}"` : ''} ${disabled ? 'disabled' : ''}>
      <button type="button" data-step="1">+</button>
    </quantity-stepper>`;
  const el = /** @type {HTMLElement} */ (document.querySelector('quantity-stepper'));
  const [minus, plus] = /** @type {HTMLButtonElement[]} */ ([...el.querySelectorAll('button')]);
  const input = /** @type {HTMLInputElement} */ (el.querySelector('input'));
  await tick(); // innerHTML connects the element before its children; it sets up next tick
  return { minus, plus, input };
}

describe('quantity stepper', () => {
  it('turns − off at the minimum and + off at the maximum', async () => {
    const { minus, plus } = await mount({ value: 1, max: 9 });
    expect(minus.disabled).toBe(true);
    expect(plus.disabled).toBe(false);
    const top = await mount({ value: 9, max: 9 });
    expect(top.minus.disabled).toBe(false);
    expect(top.plus.disabled).toBe(true);
  });

  it('keeps both buttons off while the input is disabled', async () => {
    const { minus, plus } = await mount({ value: 3, max: 9, disabled: true });
    expect(minus.disabled).toBe(true);
    expect(plus.disabled).toBe(true);
  });

  it('a click on + does nothing while disabled', async () => {
    const { plus, input } = await mount({ value: 1, disabled: true });
    plus.click();
    expect(input.value).toBe('1');
  });

  it('follows the input when it is disabled or enabled later', async () => {
    const { minus, plus, input } = await mount({ value: 2, max: 9 });
    expect(minus.disabled).toBe(false);
    expect(plus.disabled).toBe(false);
    input.disabled = true;
    await tick();
    expect(minus.disabled).toBe(true);
    expect(plus.disabled).toBe(true);
    input.disabled = false;
    await tick();
    expect(minus.disabled).toBe(false);
    expect(plus.disabled).toBe(false);
  });
});
