// The demo theme's styleguide, witherod only.
// The page is any existing page rendered with ?view=styleguide, so no admin change is needed.
// Set STYLEGUIDE_PATH if /pages/contact does not exist on the store.
import { mkdirSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { test, expect } from './fixtures.js';

const PATH = process.env.STYLEGUIDE_PATH || '/pages/contact?view=styleguide';
const WIDTHS = [375, 768, 1280, 1440];

test.beforeEach(() => {
  test.skip(test.info().project.name !== 'witherod', 'The styleguide belongs to the demo theme');
});

for (const width of WIDTHS) {
  test(`styleguide at ${width}px: no sideways scroll`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const res = await page.goto(PATH);
    expect(res?.status()).toBe(200);
    await expect(page.locator('h1')).toHaveText('Witherod Kiln: styleguide');
    await page.evaluate(() => document.fonts.ready);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, 'page must not scroll sideways').toBeLessThanOrEqual(0);
    mkdirSync('test-results', { recursive: true });
    await page.screenshot({ path: `test-results/styleguide-${width}.png`, fullPage: true });
    if (width === 1440) {
      mkdirSync('docs-site/public/media', { recursive: true });
      await page.screenshot({ path: 'docs-site/public/media/styleguide-v0.png', fullPage: true });
    }
  });
}

test('styleguide: axe finds no serious or critical issues', async ({ page }) => {
  await page.goto(PATH);
  const results = await new AxeBuilder({ page }).analyze();
  const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${v.id}: ${v.nodes.length} node(s)`)).toEqual([]);
});

test('styleguide: live controls are at least 44px tall and wide', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto(PATH);
  const small = await page.evaluate(() => {
    const selector = [
      'button:not([tabindex="-1"])',
      'input:not([type="radio"]):not([tabindex="-1"])',
      'select',
      '.swatch',
      '.link-nav:not([tabindex="-1"])',
      '.button:not([tabindex="-1"])',
    ].join(',');
    return [...document.querySelectorAll(selector)]
      .filter((el) => el.closest('main') && el.getClientRects().length > 0)
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.height < 44 || r.width < 44)
      .map(({ el, r }) => `${el.tagName.toLowerCase()}.${el.className} ${r.width}×${r.height}`);
  });
  expect(small).toEqual([]);
});

test('styleguide: keyboard reaches every live component, dialog keeps and returns focus', async ({
  page,
}) => {
  await page.goto(PATH);
  /** @type {Set<string>} */
  const reached = new Set();
  for (let i = 0; i < 120; i++) {
    await page.keyboard.press('Tab');
    const id = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return '';
      return el.id || el.getAttribute('data-dialog-open') || el.className || el.tagName;
    });
    if (id) reached.add(String(id));
  }
  for (const id of ['sg-input-default', 'sg-select', 'sg-qty', 'sg-dialog', 'sg-ev-2']) {
    expect([...reached], `Tab should reach ${id}`).toContain(id);
  }

  const trigger = page.locator('[data-dialog-open="sg-dialog"]');
  await trigger.focus();
  await page.keyboard.press('Enter');
  const dialog = page.locator('#sg-dialog');
  await expect(dialog).toBeVisible();
  await expect(page.locator('#sg-dialog-title')).toBeFocused();
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    const inside = await page.evaluate(
      () =>
        !!document.activeElement?.closest('#sg-dialog') || document.activeElement === document.body,
    );
    expect(inside, 'focus stays in the dialog').toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();

  // Stepper: + and − change the value within its limits.
  const qty = page.locator('#sg-qty');
  await page.getByRole('button', { name: 'Increase quantity' }).first().click();
  await expect(qty).toHaveValue('2');
});

test('styleguide: the disabled stepper cannot be used', async ({ page }) => {
  await page.goto(PATH);
  const field = page.locator('quantity-stepper:has(#sg-qty-disabled)');
  await expect(field.locator('#sg-qty-disabled')).toBeDisabled();
  await expect(field.getByRole('button', { name: 'Increase quantity' })).toBeDisabled();
  await expect(field.getByRole('button', { name: 'Decrease quantity' })).toBeDisabled();
});

/**
 * Open the styleguide dialog and compare the page behind it before and after.
 * @param {import('@playwright/test').Page} page
 */
async function checkScrollLock(page) {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(PATH);
  await page.evaluate(() => document.fonts.ready);
  const trigger = page.locator('[data-dialog-open="sg-dialog"]');
  await trigger.scrollIntoViewIfNeeded();
  /** @returns {Promise<{ main: number[], h2: number[], scrollY: number, gutter: number }>} */
  const measure = () =>
    page.evaluate(() => {
      const r = (/** @type {Element} */ el) => {
        const b = el.getBoundingClientRect();
        return [b.left, b.width];
      };
      return {
        main: r(/** @type {Element} */ (document.querySelector('main'))),
        h2: r(/** @type {Element} */ (document.querySelector('#sg-components-title'))),
        scrollY: window.scrollY,
        gutter: window.innerWidth - document.documentElement.clientWidth,
      };
    });
  const before = await measure();
  await trigger.click();
  await expect(page.locator('#sg-dialog')).toBeVisible();
  const open = await measure();
  expect(open.main, 'page content keeps its left edge and width').toEqual(before.main);
  expect(open.h2).toEqual(before.h2);
  expect(open.scrollY).toBe(before.scrollY);
  expect(open.gutter, 'no gutter strip outside the backdrop').toBe(0);
  // The page behind does not scroll.
  await page.mouse.wheel(0, 600);
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.scrollY)).toBe(before.scrollY);
  await page.keyboard.press('Escape');
  await expect(page.locator('#sg-dialog')).toBeHidden();
  const after = await measure();
  expect(after).toEqual(before);
  return before.gutter;
}

// Playwright's headless Chromium starts with --hide-scrollbars, which gives zero-width
// scrollbars like overlay scrollbars do. The classic case launches without that flag.
test('styleguide: dialog locks scroll without moving the page (classic scrollbars)', async ({
  playwright,
}, info) => {
  const browser = await playwright.chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] });
  try {
    const context = await browser.newContext({ baseURL: info.project.use.baseURL });
    const page = await context.newPage();
    await page.request.post('/cart/clear.js');
    const gutter = await checkScrollLock(page);
    expect(gutter, 'this run has a classic scrollbar').toBeGreaterThan(0);
  } finally {
    await browser.close();
  }
});

test('styleguide: dialog locks scroll without moving the page (overlay scrollbars)', async ({
  page,
}) => {
  const gutter = await checkScrollLock(page);
  expect(gutter).toBe(0);
});
