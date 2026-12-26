#!/usr/bin/env node
// Docs media: one still per section and theme, and a short silent loop per section.
//   node scripts/capture-media.mjs <witherod|dawn>   (that theme's preview must be running)
// Stills go to docs-site/public/media/sections/, loops (demo theme only) to media/loops/ as WebM
// with a poster. Trimming uses the small ffmpeg that comes with Playwright, which writes WebM
// only: after a new recording, make its MP4 copy (H.264, same name) with a full ffmpeg.
// Shopify's preview bar is hidden, and nothing here touches the admin or the password page.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { capturePoster } from './capture-posters.mjs';
import { ROOT } from './lib/env.mjs';

const theme = process.argv[2];
if (theme !== 'witherod' && theme !== 'dawn') {
  console.error('Usage: node scripts/capture-media.mjs <witherod|dawn>');
  process.exit(1);
}
const dawn = theme === 'dawn';
const base = `http://127.0.0.1:${dawn ? 9293 : 9292}`;
const VIEW = '/pages/contact?view=';
const PRODUCT = `/products/everyday-mug${dawn ? '?view=sp-product' : ''}`;
const media = path.join(ROOT, 'docs-site/public/media');
const HIDE = '#PBarNextFrameWrapper,#preview-bar-iframe,[id*="PBar"]{display:none!important}';
/** @param {number} ms */
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** @typedef {import('@playwright/test').Page} Page */
/** @param {Page} page */
const pastButton = (page) =>
  page
    .locator('main form [type="submit"][name="add"]')
    .first()
    .evaluate((el) =>
      window.scrollTo({
        top: window.scrollY + el.getBoundingClientRect().bottom + 160,
        behavior: 'smooth',
      }),
    );
/** @param {string} id @param {number} [above] @returns {(page: Page) => Promise<void>} */
const toSection =
  (id, above = 90) =>
  async (page) => {
    await page
      .locator(`[id$="__${id}"]`)
      .first()
      .evaluate(
        (el, gap) =>
          window.scrollTo({
            top: el.getBoundingClientRect().top + window.scrollY - gap,
            behavior: 'instant',
          }),
        above,
      );
  };

/** @type {Record<string, { url: string, still: (page: Page) => Promise<void>, loop: (page: Page) => Promise<void>, before?: (page: Page) => Promise<void>, clock?: number }>} */
const SCENES = {
  'sp-sticky-atc': {
    url: PRODUCT,
    still: async (page) => {
      await pastButton(page);
      await wait(900);
    },
    loop: async (page) => {
      await wait(500);
      await pastButton(page);
      await wait(1500);
      await page.locator('[data-variant-select]').selectOption({ label: 'Rutile Blue' });
      await wait(1100);
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
      await wait(1800);
    },
  },
  'sp-size-guide': {
    url: PRODUCT,
    still: async (page) => {
      await page.locator('[data-size-guide-open]').first().click();
      await wait(400);
    },
    loop: async (page) => {
      await wait(600);
      await page.locator('[data-size-guide-open]').first().click();
      await wait(1500);
      await page.locator('.sp-size-guide__unit', { hasText: 'cm' }).click();
      await wait(1500);
      await page.keyboard.press('Escape');
      await wait(900);
    },
  },
  'sp-bundle-builder': {
    url: dawn ? `${VIEW}sp-bundle` : `${VIEW}bundle`,
    still: async (page) => {
      await toSection(dawn ? 'bundle' : 'builder')(page);
      const button = dawn ? '[data-toggle]' : '[data-more]';
      for (const handle of ['everyday-mug', 'cereal-bowl'])
        await page.locator(`[data-product="${handle}"] ${button}`).click();
      await toSection(dawn ? 'bundle' : 'builder')(page);
      await wait(400);
    },
    loop: async (page) => {
      await toSection(dawn ? 'bundle' : 'builder')(page);
      await wait(700);
      for (const handle of ['bud-vase', 'side-plate', 'cereal-bowl']) {
        await page.locator(`[data-product="${handle}"] [data-more]`).click();
        await wait(900);
      }
      await page.locator('[data-remove]').first().click();
      await wait(1000);
    },
  },
  'sp-trust-badges': {
    // The demo's own home page. In Dawn the test page: its bar counts down to a test date years
    // ahead, so it stays out of the picture.
    url: dawn ? `${VIEW}sp-content` : '/',
    still: async (page) => {
      if (dawn) await page.addStyleTag({ content: 'sp-countdown{display:none!important}' });
      await toSection(dawn ? 'row' : 'trust', dawn ? 90 : 300)(page);
      await wait(900);
    },
    // Nothing in this section moves, so the page scrolls a little. All badges stay in view.
    before: toSection('trust', 560),
    loop: async (page) => {
      await wait(1200);
      for (const by of [330, -330]) {
        await page.evaluate((y) => window.scrollBy({ top: y, behavior: 'smooth' }), by);
        await wait(by > 0 ? 2600 : 1300);
      }
    },
  },
  'sp-faq': {
    url: dawn ? `${VIEW}sp-content` : `${VIEW}faq`,
    still: async (page) => {
      await toSection('faq')(page);
      await page.locator('.sp-faq__summary').first().click();
      await wait(400);
    },
    loop: async (page) => {
      await wait(600);
      for (const n of [0, 1, 2]) {
        await page.locator('.sp-faq__summary').nth(n).click();
        await wait(1300);
      }
    },
  },
  'sp-announcement-countdown': {
    url: dawn ? `${VIEW}sp-content` : '/',
    still: async () => {},
    // The Dawn test page ends in June 2035: show it two days before.
    clock: dawn ? Date.UTC(2035, 5, 13, 9, 48) : undefined,
    loop: async () => wait(4500),
  },
};

const only = process.argv[3];
const browser = await chromium.launch();
/** @param {object} [options] */
const open = async (options = {}) => {
  const context = await browser.newContext({
    viewport: { width: 1200, height: 750 },
    locale: 'en-US',
    timezoneId: 'America/New_York',
    baseURL: base,
    ...options,
  });
  const page = await context.newPage();
  await page.addInitScript((css) => {
    document.addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style');
      style.textContent = css;
      document.head.append(style);
    });
  }, HIDE);
  return { context, page };
};
/** @param {Page} page @param {string} url */
const go = async (page, url) => {
  const response = await page.goto(url);
  // The store limits busy visitors: stop, don't retry.
  if (response?.status() !== 200) throw new Error(`${url} answered ${response?.status()}`);
  await page.evaluate(() => document.fonts.ready);
  await wait(900);
};

for (const [name, scene] of Object.entries(SCENES)) {
  if (only && only !== name) continue;
  mkdirSync(path.join(media, 'sections'), { recursive: true });
  const still = await open();
  if (scene.clock) {
    // Shopify's own scripts stay out while the clock is moved: they break the preview's session.
    await still.page.route('**/*', (route) => {
      const wanted = ['document', 'stylesheet', 'font', 'image'];
      const ours = /\/sp-[\w-]+\.js/.test(route.request().url());
      return ours || wanted.includes(route.request().resourceType())
        ? route.continue()
        : route.abort();
    });
    await still.page.clock.install({ time: scene.clock });
  }
  await go(still.page, scene.url);
  await scene.still(still.page);
  const file = path.join(media, 'sections', `${name}-${theme}.jpg`);
  await still.page.screenshot({ path: file, type: 'jpeg', quality: 82 });
  await still.context.close();
  console.log(`${path.basename(file)} ${Math.round(statSync(file).size / 1024)} KB`);
  await wait(2000);

  if (dawn) continue;
  mkdirSync(path.join(media, 'loops'), { recursive: true });
  const dir = mkdtempSync(path.join(tmpdir(), 'sp-loop-'));
  const size = { width: 1280, height: 800 };
  const started = Date.now();
  const { context, page } = await open({ viewport: size, recordVideo: { dir, size } });
  await go(page, scene.url);
  if (scene.before) {
    await scene.before(page);
    await wait(900);
  }
  const from = (Date.now() - started) / 1000;
  await scene.loop(page);
  const length = (Date.now() - started) / 1000 - from;
  await context.close();
  const raw = path.join(dir, readdirSync(dir)[0]);
  const loop = path.join(media, 'loops', `${name}.webm`);
  const cache = path.join(homedir(), '.cache/ms-playwright');
  const tool = readdirSync(cache).find((d) => d.startsWith('ffmpeg-'));
  const ffmpeg = path.join(cache, tool ?? '', 'ffmpeg-linux');
  // The recording starts with an empty page while the shop loads: cut that off.
  const cut = ['-ss', from.toFixed(2), '-t', Math.min(length, 8).toFixed(2)];
  const encode = ['-an', '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '36', '-cpu-used', '4'];
  execFileSync(ffmpeg, ['-y', '-loglevel', 'error', '-i', raw, ...cut, ...encode, loop]);
  rmSync(dir, { recursive: true });
  await capturePoster(browser, name);
  console.log(
    `${path.basename(loop)} ${Math.round(statSync(loop).size / 1024)} KB, ${length.toFixed(1)} s`,
  );
  await wait(2000);
}
await browser.close();
