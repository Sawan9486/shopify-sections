// Screenshots for the visual review, 200% zoom, reduced motion and fonts.
// Screenshots go to test-results/ (git-ignored) and are looked at by a person, not diffed.
import { mkdirSync } from 'node:fs';
import { test, expect } from './fixtures.js';

const STYLEGUIDE = process.env.STYLEGUIDE_PATH || '/pages/contact?view=styleguide';
const witherodOnly = () => test.skip(test.info().project.name !== 'witherod', 'Demo theme only');

/**
 * Scroll to the bottom and back, so lazy images and scroll-reveal content (Dawn's
 * "reveal sections on scroll") are drawn before a full-page screenshot.
 * @param {import('@playwright/test').Page} page
 */
async function revealAll(page) {
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += window.innerHeight / 2) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 120));
    }
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(400);
}

/** @param {import('@playwright/test').Page} page */
const sidewaysScroll = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.beforeAll(() => mkdirSync('test-results', { recursive: true }));

for (const width of [375, 1440]) {
  test(`home page at ${width}px: screenshot, no sideways scroll`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0);
    await revealAll(page);
    await page.screenshot({
      path: `test-results/home-${info.project.name}-${width}.png`,
      fullPage: true,
    });
  });
}

for (const width of [375, 1280]) {
  test(`styleguide dialog open at ${width}px: screenshot`, async ({ page }) => {
    witherodOnly();
    await page.setViewportSize({ width, height: 900 });
    await page.goto(STYLEGUIDE);
    await page.evaluate(() => document.fonts.ready);
    await page.locator('[data-dialog-open="sg-dialog"]').click();
    await expect(page.locator('#sg-dialog')).toBeVisible();
    await page.waitForTimeout(300); // let the 180 ms open finish
    await page.screenshot({ path: `test-results/dialog-${width}.png` });
  });
}

test('200% zoom at 1280 (640px viewport): no sideways scroll', async ({ page }) => {
  witherodOnly();
  await page.setViewportSize({ width: 640, height: 450 });
  for (const path of ['/', STYLEGUIDE]) {
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    expect(await sidewaysScroll(page), `${path} scrolls sideways at 640px`).toBeLessThanOrEqual(0);
  }
  await page.screenshot({ path: 'test-results/styleguide-640.png', fullPage: true });
});

test('reduced motion: no transition or animation runs', async ({ page }) => {
  witherodOnly();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(STYLEGUIDE);
  const moving = await page.evaluate(() => {
    /** @param {string} list */
    const longest = (list) => Math.max(...list.split(',').map((s) => parseFloat(s) || 0));
    return [...document.querySelectorAll('body *')]
      .map((el) => ({ el, cs: getComputedStyle(el) }))
      .filter(
        ({ cs }) =>
          (longest(cs.transitionDuration) > 0.01 && cs.transitionProperty !== 'none') ||
          (cs.animationName !== 'none' && longest(cs.animationDuration) > 0.01),
      )
      .map(({ el }) => `${el.tagName.toLowerCase()}.${el.className}`);
  });
  expect(moving).toEqual([]);
  // Opening the dialog must not animate either.
  await page.locator('[data-dialog-open="sg-dialog"]').click();
  const anims = await page.evaluate(() =>
    document
      .getAnimations()
      .filter((a) => {
        const d = a.effect?.getComputedTiming().duration;
        return typeof d === 'number' && d > 10;
      })
      .map((a) => /** @type {any} */ (a).animationName || a.id || 'animation'),
  );
  expect(anims).toEqual([]);
});

test('fonts: two preloads, each downloaded once, used, no fallback showing', async ({ page }) => {
  witherodOnly();
  /** @type {Map<string, number>} */
  const fontHits = new Map();
  /** @type {string[]} */
  const warnings = [];
  page.on('response', (res) => {
    const url = new URL(res.url());
    if (url.pathname.endsWith('.woff2')) {
      const name = url.pathname.split('/').pop() ?? '';
      fontHits.set(name, (fontHits.get(name) ?? 0) + 1);
    }
  });
  page.on('console', (msg) => {
    if (/preload/i.test(msg.text())) warnings.push(msg.text());
  });
  await page.goto('/', { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  // Chrome logs "preloaded but not used" a few seconds after load.
  await page.waitForTimeout(4000);

  const preloads = await page.evaluate(() =>
    [...document.querySelectorAll('link[rel="preload"][as="font"]')].map(
      (l) => /** @type {HTMLLinkElement} */ (l).href.split('?')[0].split('/').pop() ?? '',
    ),
  );
  expect(preloads.sort()).toEqual(['fraunces-roman.woff2', 'instrument-sans.woff2']);
  for (const name of preloads) expect(fontHits.get(name), `${name} downloads`).toBe(1);
  expect(warnings).toEqual([]);

  const loaded = await page.evaluate(() =>
    [...document.fonts]
      .filter((f) => f.status === 'loaded')
      .map((f) => `${f.family.replace(/["']/g, '')} ${f.style}`),
  );
  expect(loaded).toContain('Fraunces normal');
  expect(loaded).toContain('Instrument Sans normal');
});
