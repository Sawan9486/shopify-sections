#!/usr/bin/env node
// Side-by-side pictures: each pack section next to a part of Dawn that does a similar job.
//   node scripts/capture-native.mjs   (the Dawn preview must be running)
// Writes docs-site/public/media/native/<section>.jpg. Pages: tests/fixtures/dawn/.
import { mkdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { ROOT } from './lib/env.mjs';

const out = path.join(ROOT, 'docs-site/public/media/native');
mkdirSync(out, { recursive: true });
const PRODUCT = '/products/everyday-mug?view=sp-product';
const NATIVE = '/pages/contact?view=sp-native';
/** @param {string} id */
const section = (id) => `[id$="__${id}"]`;

/** @type {[string, string, string, string, string][]} section, page, Dawn's part, ours, Dawn's name */
const PAIRS = [
  ['sp-announcement-countdown', NATIVE, '.utility-bar', section('bar'), 'Announcement bar'],
  ['sp-trust-badges', NATIVE, section('native-columns'), section('pack-badges'), 'Multicolumn'],
  ['sp-faq', NATIVE, section('native-faq'), section('pack-faq'), 'Collapsible content'],
  [
    'sp-bundle-builder',
    NATIVE,
    section('native-collection'),
    section('pack-bundle'),
    'Featured collection',
  ],
  [
    'sp-sticky-atc',
    PRODUCT,
    'product-info .product__info-container',
    '.sp-sticky-atc__bar',
    'Product form',
  ],
  [
    'sp-size-guide',
    PRODUCT,
    'product-info .product__info-container',
    '.sp-size-guide__dialog',
    'Product form',
  ],
];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, locale: 'en-US' });
const sheet = await browser.newPage({ viewport: { width: 1280, height: 900 } });
let open = '';
for (const [name, url, theirs, ours, label] of PAIRS) {
  if (open !== url) {
    const response = await page.goto(`http://127.0.0.1:9293${url}`);
    if (response?.status() !== 200) throw new Error(`${url} answered ${response?.status()}`);
    await page.addStyleTag({
      content: '#PBarNextFrameWrapper,#preview-bar-iframe,[id*="PBar"]{display:none!important}',
    });
    // Dawn reveals its sections as they scroll into view.
    await page.evaluate(async () => {
      for (let y = 0; y < document.documentElement.scrollHeight; y += 400) {
        window.scrollTo(0, y);
        await new Promise((resolve) => setTimeout(resolve, 120));
      }
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(800);
    open = url;
  }
  const shot = async (/** @type {string} */ selector) =>
    (await page.locator(selector).first().screenshot({ type: 'png' })).toString('base64');
  const left = await shot(theirs);
  if (name === 'sp-sticky-atc') {
    await page
      .locator('main form [type="submit"][name="add"]')
      .first()
      .evaluate((el) =>
        window.scrollTo(0, window.scrollY + el.getBoundingClientRect().bottom + 200),
      );
  }
  if (name === 'sp-size-guide') await page.locator('[data-size-guide-open]').first().click();
  await page.waitForTimeout(700);
  const right = await shot(ours);
  if (name === 'sp-size-guide') await page.keyboard.press('Escape');
  await sheet.setContent(`<body style="margin:0;padding:24px;background:#e9e9e9;font:15px sans-serif;width:1232px">
    ${[
      [`Dawn: ${label}`, left],
      [`Section pack: ${name}`, right],
    ]
      .map(
        ([title, data]) =>
          `<p style="margin:0 0 8px">${title}</p><img style="display:block;max-width:100%;max-height:760px;margin-bottom:24px;background:#fff" src="data:image/png;base64,${data}">`,
      )
      .join('')}`);
  await sheet.waitForTimeout(200);
  const file = path.join(out, `${name}.jpg`);
  await sheet.locator('body').screenshot({ path: file, type: 'jpeg', quality: 84 });
  console.log(`${path.basename(file)} ${Math.round(statSync(file).size / 1024)} KB`);
  await page.waitForTimeout(1500);
}
await browser.close();
