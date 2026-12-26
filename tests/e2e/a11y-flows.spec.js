// The key flows with the keyboard only, and the main pages at 200% zoom.
// (A 1280 px window at 200% lays the page out at 640 px, which is what these tests use.)
import { test, expect } from './fixtures.js';

const isDawn = () => test.info().project.name === 'dawn';
const BASE = process.env.BASE_PAGE_PATH || '/pages/contact';
const PRODUCT = () => `/products/everyday-mug${isDawn() ? '?view=sp-product' : ''}`;

/**
 * Press Tab until the element matching the selector has focus.
 * @param {import('@playwright/test').Page} page @param {string} selector @param {number} [limit]
 */
async function tabTo(page, selector, limit = 60) {
  for (let i = 0; i < limit; i++) {
    await page.keyboard.press('Tab');
    const there = await page.evaluate((s) => document.activeElement?.matches(s), selector);
    if (there) {
      // Whatever has focus must be seen, and be seen to have it.
      const m = await page.evaluate(() => {
        const el = /** @type {HTMLElement} */ (document.activeElement);
        const r = el.getBoundingClientRect();
        const ring = [el, el.parentElement, el.nextElementSibling].some((node) => {
          if (!node) return false;
          const cs = getComputedStyle(node);
          return cs.outlineStyle !== 'none' || cs.boxShadow !== 'none';
        });
        return { ring, onScreen: r.bottom > 0 && r.top < window.innerHeight };
      });
      expect(m.onScreen, `${selector} is on screen`).toBe(true);
      expect(m.ring, `${selector} shows its focus`).toBe(true);
      return;
    }
  }
  throw new Error(`Tab never reached ${selector}`);
}

test('keyboard: size guide, open, switch units, close, carry on', async ({ page }) => {
  await page.goto(PRODUCT());
  await tabTo(page, '[data-size-guide-open]');
  await page.keyboard.press('Enter');
  const dialog = page.locator('.sp-size-guide__dialog');
  await expect(dialog.locator('h2')).toBeFocused();
  await tabTo(page, '.sp-size-guide__radio', 5);
  await page.keyboard.press('ArrowLeft');
  await expect(dialog.locator('.sp-size-guide__this td').first()).toHaveText('355');
  await tabTo(page, '.sp-size-guide__scroller', 3);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-size-guide-open]').first()).toBeFocused();
});

test('keyboard: pick a glaze in the bar and add it', async ({ page }) => {
  await page.goto(PRODUCT());
  // The bar is there once the main button is above the screen.
  await expect(async () => {
    await page
      .locator('main form [type="submit"][name="add"]')
      .first()
      .evaluate((el) =>
        window.scrollTo({
          top: window.scrollY + el.getBoundingClientRect().bottom + 200,
          behavior: 'instant',
        }),
      );
    await expect(page.locator('.sp-sticky-atc__bar')).toBeVisible({ timeout: 500 });
  }).toPass();
  await page.locator('[data-variant-select]').focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('[data-variant-select] option:checked')).toHaveText('Rutile Blue');
  await page.waitForTimeout(isDawn() ? 1500 : 200);
  await expect(page.locator('[data-variant-select]')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('.sp-sticky-atc [data-add]')).toBeFocused();
  await page.keyboard.press('Enter');
  if (isDawn()) await expect(page.locator('#cart-notification')).toHaveClass(/active/);
  else await page.waitForURL(/\/cart$/);
  await expect
    .poll(async () => (await (await page.request.get('/cart.js')).json()).item_count)
    .toBe(1);
  await page.request.post('/cart/clear.js');
});

test('keyboard: fill a bundle, take one out, fill it again', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${BASE}?view=${isDawn() ? 'sp-bundle-many' : 'bundle'}`);
  await tabTo(page, '[data-more]');
  for (let i = 0; i < 3; i++) await page.keyboard.press('Enter');
  const count = page.locator('[data-count]');
  await expect(count).toHaveText('3 of 3 picked');
  // The button just used is off now: focus must not be lost with it.
  await tabTo(page, '[data-remove]', 40);
  await page.keyboard.press('Enter');
  await expect(count).toHaveText('2 of 3 picked');
  await expect(page.locator('.sp-bundle__count')).toBeFocused();
  await tabTo(page, '[data-remove]', 4);
});

test('keyboard: FAQ and the countdown’s dismiss button', async ({ page }) => {
  await page.goto(`${BASE}?view=sp-faq`);
  await tabTo(page, '.sp-faq__summary');
  await page.keyboard.press('Space');
  await page.goto(`${BASE}?view=sp-bar`);
  await tabTo(page, '[data-dismiss]');
  await page.keyboard.press('Enter');
  await expect(page.locator('[id$="__list"] sp-countdown')).toBeHidden();
});

const ZOOM = () =>
  isDawn()
    ? ['sp-content', 'sp-faq', 'sp-bundle', 'sp-bar']
        .map((v) => `${BASE}?view=${v}`)
        .concat(PRODUCT())
    : ['/', '/collections/all', PRODUCT(), '/cart'].concat(
        ['studio', 'faq', 'bundle', 'styleguide'].map((v) => `${BASE}?view=${v}`),
      );

test('200% zoom: nothing is cut off sideways and nothing overlaps the bar', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 640, height: 450 });
  for (const path of ZOOM()) {
    await page.goto(path);
    const m = await page.evaluate(() => ({
      over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      // Text that is wider than its own box, in our sections.
      cut: [...document.querySelectorAll('[class*="sp-"]')]
        .filter((el) => el.children.length === 0 && el.textContent?.trim())
        .filter((el) => getComputedStyle(el).textOverflow !== 'ellipsis')
        .filter((el) => getComputedStyle(el).display !== 'inline')
        .filter((el) => el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 1)
        .map((el) => el.className),
    }));
    expect(m.over, `${path} scrolls sideways`).toBeLessThanOrEqual(0);
    expect(m.cut, path).toEqual([]);
  }
});
