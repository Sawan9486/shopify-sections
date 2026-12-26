// What the sections do in the theme editor, as far as it can be tested without it.
// The editor talks to the page with shopify:* events and re-inserts a section's HTML after each
// change; both are done here by hand. Settings and the editor's own screen need a person.
import { test, expect } from './fixtures.js';

const isDawn = () => test.info().project.name === 'dawn';
const VIEW = `${process.env.BASE_PAGE_PATH || '/pages/contact'}?view=`;
const PRODUCT = () => `/products/everyday-mug${isDawn() ? '?view=sp-product' : ''}`;

/**
 * What the editor does on every setting change: fetch the section's HTML, parse it with
 * DOMParser and put it in place of the old one. DOMParser has no scripting, so the content of a
 * <noscript> becomes real elements. (Setting innerHTML would not show that.)
 * @param {import('@playwright/test').Page} page @param {string} tag
 */
async function reload(page, tag) {
  await page.evaluate(async (name) => {
    const old = /** @type {HTMLElement} */ (
      document.querySelector(name)?.closest('.shopify-section')
    );
    // The address the page was opened with: Dawn drops ?view= when the variant changes.
    const [{ name: address }] = performance.getEntriesByType('navigation');
    const html = await (await fetch(address)).text();
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    const fresh = parsed.getElementById(old.id);
    if (!fresh) throw new Error(`${old.id} is not in the fetched page`);
    old.dispatchEvent(new Event('shopify:section:unload', { bubbles: true }));
    old.replaceWith(fresh);
    fresh.dispatchEvent(new Event('shopify:section:load', { bubbles: true }));
  }, tag);
}

/** @param {import('@playwright/test').Page} page @param {string} tag @param {string} type */
const send = (page, tag, type) =>
  page.evaluate(
    ([name, event]) =>
      document
        .querySelector(name)
        ?.closest('.shopify-section')
        ?.dispatchEvent(new Event(event, { bubbles: true })),
    [tag, type],
  );

/** @param {import('@playwright/test').Page} page */
function errors(page) {
  /** @type {string[]} */
  const list = [];
  page.on('pageerror', (error) => list.push(error.message));
  return list;
}

test('editor: the size guide works after a change, and opens while selected', async ({ page }) => {
  const seen = errors(page);
  await page.goto(PRODUCT());
  const dialog = page.locator('.sp-size-guide__dialog');
  const overflow = () => page.evaluate(() => document.documentElement.style.overflow);
  await reload(page, 'sp-size-guide');
  await expect(
    page.locator('sp-size-guide noscript style'),
    'the swap is like the real one',
  ).toHaveCount(1);
  await expect(dialog, 'no table in the page').toBeHidden();
  await page.locator('[data-size-guide-open]').first().click();
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate((el) => el.matches(':modal'))).toBe(true);
  await dialog.locator('.sp-size-guide__unit', { hasText: 'cm' }).click();
  await expect(dialog.locator('.sp-size-guide__this td').first()).toHaveText('355');
  await dialog.locator('[data-size-guide-close]').click();
  await expect(dialog).toBeHidden();
  expect(await overflow()).toBe('');

  await send(page, 'sp-size-guide', 'shopify:section:select');
  await expect(dialog).toBeVisible();
  await reload(page, 'sp-size-guide');
  await expect(dialog, 'open again after a change').toBeVisible();
  const inside = () => dialog.evaluate((el) => el.contains(document.activeElement));
  expect(await inside(), 'takes no focus from the editor').toBe(false);
  await send(page, 'sp-size-guide', 'shopify:section:select');
  await expect(dialog, 'the editor may select it again').toBeVisible();
  await send(page, 'sp-size-guide', 'shopify:section:deselect');
  await expect(dialog).toBeHidden();
  expect(await overflow()).toBe('');
  await reload(page, 'sp-size-guide');
  await expect(dialog, 'not selected any more').toBeHidden();
  expect(seen).toEqual([]);
});

test('editor: the sticky bar works after a change, and shows while selected', async ({ page }) => {
  const seen = errors(page);
  await page.goto(PRODUCT());
  const bar = page.locator('.sp-sticky-atc__bar');
  await expect(bar).toBeHidden();
  await send(page, 'sp-sticky-atc', 'shopify:section:select');
  await expect(bar).toBeVisible();
  await reload(page, 'sp-sticky-atc');
  await expect(bar, 'still there after a change').toBeVisible();
  await page
    .locator('main fieldset input[type="radio"][value="Rutile Blue"]')
    .first()
    .evaluate((el) => /** @type {HTMLInputElement} */ (el).click());
  await expect(page.locator('[data-variant-select] option:checked')).toHaveText('Rutile Blue');
  await send(page, 'sp-sticky-atc', 'shopify:section:deselect');
  await expect(bar).toBeHidden();
  await reload(page, 'sp-sticky-atc');
  await expect(bar).toBeHidden();
  expect(seen).toEqual([]);
});

test('editor: the bundle builder works after a change', async ({ page }) => {
  const seen = errors(page);
  await page.goto(`${VIEW}sp-bundle`);
  await page.locator('[data-toggle]').first().click();
  await reload(page, 'sp-bundle-builder');
  await expect(page.locator('sp-bundle-builder noscript style')).toHaveCount(1);
  await expect(page.locator('.sp-bundle__tray')).toBeVisible();
  await expect(page.locator('.sp-bundle__select').first()).toBeVisible();
  await expect(page.locator('[data-count]')).toHaveText('0 of 3 picked');
  await page.locator('[data-toggle]').first().click();
  await expect(page.locator('[data-count]'), 'one click, one pick').toHaveText('1 of 3 picked');
  expect(seen).toEqual([]);
});

test('editor: the FAQ works after a change', async ({ page }) => {
  const seen = errors(page);
  await page.goto(`${VIEW}sp-faq`);
  await reload(page, 'sp-faq');
  const first = page.locator('sp-faq').first();
  await first.locator('.sp-faq__toggle').click();
  await expect(first.locator('details[open]')).toHaveCount(3);
  expect(seen).toEqual([]);
});

test('editor: countdown and trust badges work after a change', async ({ page }) => {
  const seen = errors(page);
  await page.goto(`${VIEW}sp-content`);
  const value = page.locator('main sp-countdown [data-value]');
  await expect(value).toHaveText(/\d+d \d+h \d+m/);
  await reload(page, 'main sp-countdown');
  await expect(value).toHaveText(/\d+d \d+h \d+m/);
  const badges = page.locator('.sp-trust-badges--row .sp-trust-badges__item');
  await reload(page, '.sp-trust-badges--row');
  await expect(badges).toHaveCount(4);
  await expect(badges.first()).toBeVisible();
  expect(seen).toEqual([]);
});

test('editor: the demo product form keeps one variant field after a change', async ({ page }) => {
  test.skip(isDawn(), 'Dawn has its own product form');
  const seen = errors(page);
  await page.goto(PRODUCT());
  await reload(page, 'variant-picker');
  await expect(page.locator('.product__size-guide')).toBeVisible();
  await page
    .locator('main fieldset input[type="radio"][value="Rutile Blue"]')
    .first()
    .evaluate((el) => /** @type {HTMLInputElement} */ (el).click());
  const ids = await page
    .locator('[data-product-form]')
    .evaluate((el) => new FormData(/** @type {HTMLFormElement} */ (el)).getAll('id'));
  expect(ids).toHaveLength(1);
  expect(page.url()).toContain(`variant=${ids[0]}`);
  expect(seen).toEqual([]);
});
