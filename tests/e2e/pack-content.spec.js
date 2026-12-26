// Trust badges, FAQ and countdown bar, the same tests in Dawn and in
// the demo theme. The pages come from tests/fixtures/ (synced by the dev servers); their bars
// end on 15 June 2035, 10:00 New York (14:00 UTC), and page.clock moves the browser there.
import AxeBuilder from '@axe-core/playwright';
import { test, expect } from './fixtures.js';

const VIEW = `${process.env.BASE_PAGE_PATH || '/pages/contact'}?view=`;
const DEADLINE = Date.UTC(2035, 5, 15, 14);
const MIN = 60_000;

/**
 * Add up layout shifts from the first paint. In the demo theme, all of them. In Dawn, those that
 * move something inside <main>, where our sections are: its header and footer shift by
 * themselves on some loads, on pages without our sections too (its cart, 24 Dec 2026).
 * @param {import('@playwright/test').Page} page
 */
function watchShift(page) {
  const mainOnly = test.info().project.name === 'dawn';
  return page.addInitScript((only) => {
    const win = /** @type {any} */ (window);
    win.__cls = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const shift = /** @type {any} */ (entry);
        const inMain = shift.sources.some((/** @type {any} */ s) =>
          (s.node?.nodeType === 3 ? s.node.parentElement : s.node)?.closest?.('main'),
        );
        if (!shift.hadRecentInput && (inMain || !only)) win.__cls += shift.value;
      }
    }).observe({ type: 'layout-shift', buffered: true });
  }, mainOnly);
}
/** @param {import('@playwright/test').Page} page @returns {Promise<number>} */
const shift = (page) => page.evaluate(() => /** @type {any} */ (window).__cls);

/** @param {import('@playwright/test').Page} page */
function packScripts(page) {
  /** @type {Set<string>} */
  const names = new Set();
  page.on('request', (r) => {
    const m = /\/(sp-[\w-]+\.js)/.exec(r.url());
    if (m) names.add(m[1]);
  });
  return names;
}

/**
 * Set the browser's clock. Shopify's own page scripts are kept out: with a clock in 2035 they
 * make the CLI preview lose its storefront session (every later request answers 401).
 * @param {import('@playwright/test').Page} page
 * @param {number} time
 */
async function setClock(page, time) {
  await page.route('**/*', (route) => {
    const type = route.request().resourceType();
    const ours = /\/sp-[\w-]+\.js/.test(route.request().url());
    return ours || ['document', 'stylesheet', 'font', 'image'].includes(type)
      ? route.continue()
      : route.abort();
  });
  await page.clock.install({ time });
}

/** @param {import('@playwright/test').Page} page @param {string} id section key in the fixture */
const bar = (page, id) => page.locator(`[id$="__${id}"] sp-countdown`);

for (const width of [320, 375, 768, 1280, 1440]) {
  test(`content page at ${width}px: no sideways scroll, layout shift 0`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await watchShift(page);
    await page.goto(`${VIEW}sp-content`);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(over).toBeLessThanOrEqual(0);
    expect(await shift(page)).toBeLessThan(0.001);
  });
}

for (const view of ['sp-content', 'sp-faq', 'sp-bar']) {
  test(`${view}: axe finds nothing serious in our sections`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto(VIEW + view);
    const results = await new AxeBuilder({ page }).include('main').analyze();
    const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([]);
  });
}

// ---------- trust badges ----------

test('badges: hidden icons, theme fonts, 44px or em sizes, no script', async ({ page }) => {
  const scripts = packScripts(page);
  await page.goto(`${VIEW}sp-content`);
  const row = page.locator('.sp-trust-badges--row');
  await expect(row.locator('.sp-trust-badges__item')).toHaveCount(4);
  const m = await row.evaluate((el) => {
    const svg = /** @type {SVGElement} */ (el.querySelector('svg'));
    const item = /** @type {HTMLElement} */ (el.querySelector('.sp-trust-badges__item'));
    const text = /** @type {HTMLElement} */ (el.querySelector('.sp-trust-badges__text'));
    return {
      svgs: [...el.querySelectorAll('svg')].map((s) => s.getAttribute('aria-hidden')),
      stroke: getComputedStyle(svg).strokeWidth,
      ratio: svg.getBoundingClientRect().width / parseFloat(getComputedStyle(item).fontSize),
      font: getComputedStyle(text).fontFamily,
      bodyFont: getComputedStyle(document.body).fontFamily,
    };
  });
  expect(m.svgs).toEqual(['true', 'true', 'true', 'true']);
  expect(m.stroke).toBe('1.5px');
  expect(m.ratio).toBeCloseTo(1.25, 2);
  expect(m.font).toBe(m.bodyFont);
  // The page also holds a bar and an FAQ without "expand all": only the bar needs a script.
  expect([...scripts].filter((s) => s !== 'sp-announcement-countdown.js')).toEqual([]);
});

test('badges: centred badges have a centred heading, in both layouts', async ({ page }) => {
  await page.goto(`${VIEW}sp-content`);
  const section = page.locator('.sp-trust-badges--row').first();
  const title = section.locator('.sp-trust-badges__title');
  await expect(title).toHaveCSS('text-align', /start|left/);
  await section.evaluate((el) =>
    el.classList.replace('sp-trust-badges--left', 'sp-trust-badges--center'),
  );
  await expect(title).toHaveCSS('text-align', 'center');
  await page
    .locator('.sp-trust-badges--center')
    .evaluate((el) => el.classList.replace('sp-trust-badges--row', 'sp-trust-badges--grid'));
  await expect(page.locator('.sp-trust-badges--center .sp-trust-badges__title')).toHaveCSS(
    'text-align',
    'center',
  );
});

test('badges: the first ones keep their place while the last is still loading', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${VIEW}sp-content`);
  // The browser may paint before the last badge has arrived: take it away and compare.
  const lefts = await page
    .locator('.sp-trust-badges--row .sp-trust-badges__list')
    .evaluate((el) => {
      const read = () => [...el.children].slice(0, 3).map((c) => c.getBoundingClientRect().left);
      const full = read();
      el.lastElementChild?.remove();
      return { full, partial: read() };
    });
  expect(lefts.partial).toEqual(lefts.full);
});

test('badges at 375: the row scrolls with snap and by keyboard, the grid has 2 columns', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto(`${VIEW}sp-content`);
  const list = page.locator('.sp-trust-badges--row .sp-trust-badges__list');
  const m = await list.evaluate((el) => ({
    inner: el.scrollWidth,
    outer: el.clientWidth,
    snap: getComputedStyle(el).scrollSnapType,
    box: [el.getBoundingClientRect().left, el.getBoundingClientRect().right],
    first: el.children[0].getBoundingClientRect().left,
    title: document.querySelector('.sp-trust-badges__title')?.getBoundingClientRect().left,
  }));
  expect(m.inner).toBeGreaterThan(m.outer);
  expect(m.snap).toMatch(/^x/);
  expect(m.box, 'the row runs to both screen edges').toEqual([0, 375]);
  expect(m.first, 'its first badge lines up with the title').toBe(m.title);
  await list.focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => list.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  const columns = await page
    .locator('.sp-trust-badges--grid .sp-trust-badges__list')
    .evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
  expect(columns).toBe(2);
});

// ---------- FAQ ----------

test('faq: one valid FAQPage, hostile text stays text', async ({ page }) => {
  await page.goto(`${VIEW}sp-faq`);
  const blocks = page.locator('script[type="application/ld+json"][data-sp-faq-jsonld]');
  await expect(blocks, 'two FAQ sections, one block').toHaveCount(1);
  const data = JSON.parse((await blocks.textContent()) ?? '');
  expect(data).toEqual({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: 'Is "food-safe" <b>really</b> safe? </script><script>window.__pwned=1</script>',
        acceptedAnswer: {
          '@type': 'Answer',
          text: expect.stringMatching(
            /^Yes: "tested" & fired\. +Even <\/script><script>window\.__pwned=2<\/script> <5% shrink, it's fine\.$/,
          ),
        },
      },
      {
        '@type': 'Question',
        name: 'Back\\slash and 100% café?',
        acceptedAnswer: { '@type': 'Answer', text: expect.stringMatching(/^One +Two$/) },
      },
    ],
  });
  expect(await page.evaluate(() => /** @type {any} */ (window).__pwned)).toBeUndefined();
  await expect(page.locator('.sp-faq__question').first()).toContainText('<b>really</b>');
  await expect(page.locator('.sp-faq__question b')).toHaveCount(0);
});

test('faq: keyboard, one open at a time, expand all', async ({ page }) => {
  const scripts = packScripts(page);
  await page.goto(`${VIEW}sp-faq`);
  const first = page.locator('[id$="__first"]');
  const items = first.locator('details');
  await expect(items.nth(0)).toHaveAttribute('open', '');
  await items.nth(1).locator('summary').focus();
  await page.keyboard.press('Enter');
  await expect(items.nth(1)).toHaveAttribute('open', '');
  await expect(items.nth(0), 'the other one closes').not.toHaveAttribute('open', '');
  await page.keyboard.press('Space');
  await expect(items.nth(1)).not.toHaveAttribute('open', '');
  const outline = await items
    .nth(1)
    .locator('summary')
    .evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(outline).not.toBe('none');
  const height = await items
    .nth(1)
    .locator('summary')
    .evaluate((el) => el.getBoundingClientRect().height);
  expect(height).toBeGreaterThanOrEqual(44);

  const button = first.locator('.sp-faq__toggle');
  await button.click();
  await expect(first.locator('details[open]')).toHaveCount(3);
  await expect(button).toHaveText('Collapse all');
  await button.click();
  await expect(first.locator('details[open]')).toHaveCount(0);
  expect([...scripts].filter((s) => s === 'sp-faq.js')).toEqual(['sp-faq.js']);
});

test('faq and badges work with JavaScript off', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const page = await context.newPage();
  await page.goto(`${VIEW}sp-content`);
  const item = page.locator('.sp-faq__item').nth(1);
  await item.locator('summary').click();
  await expect(item.locator('.sp-faq__answer')).toBeVisible();
  await expect(page.locator('.sp-trust-badges__item').first()).toBeVisible();
  await expect(bar(page, 'bar').locator('[data-message]')).toBeVisible();
  await context.close();
});

test('faq: animation off under reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`${VIEW}sp-faq`);
  const durations = await page.locator('.sp-faq__item').evaluateAll((els) =>
    els.map((el) => {
      const cs = getComputedStyle(el, '::details-content');
      return Math.max(...cs.transitionDuration.split(',').map(parseFloat));
    }),
  );
  expect(Math.max(...durations)).toBeLessThanOrEqual(0.01);
});

// ---------- countdown ----------

test('countdown: before the deadline, each style and zone', async ({ page }) => {
  await setClock(page, DEADLINE - (2 * 1440 + 4 * 60 + 12) * MIN);
  await watchShift(page);
  await page.goto(`${VIEW}sp-bar`);
  const value = (/** @type {string} */ id) => bar(page, id).locator('[data-value]');
  await expect(value('hide')).toHaveText(/^2d 4h 1[12]m$/);
  await expect(value('days')).toHaveText('Ends in 2 days');
  await expect(value('zone')).toHaveText(/^1d 12h 1[12]m$/); // Auckland, 16 hours earlier
  await expect(value('badzone')).toHaveText(/^2d 4h 1[12]m$/); // unknown override: listed zone
  await expect(value('none')).toHaveCount(0);
  await expect(value('baddate')).toHaveCount(0);
  await expect(bar(page, 'baddate')).toContainText('Wrong date bar.');
  await expect(bar(page, 'plain')).toContainText('Message only.');
  await expect(bar(page, 'past'), 'Liquid skips a date long past').toHaveCount(0);
  await expect(value('hide')).toHaveAttribute('aria-label', 'Ends Fri, Jun 15, 10:00 AM EDT');
  await expect(value('hide')).toHaveAttribute('title', 'Ends Fri, Jun 15, 10:00 AM EDT');
  await expect(value('hide')).toHaveAttribute('aria-live', 'off');
  expect(await value('hide').evaluate((el) => getComputedStyle(el).fontVariantNumeric)).toBe(
    'tabular-nums',
  );
  await page.clock.runFor(5 * MIN);
  await expect(value('hide')).toHaveText(/^2d 4h [67]m$/);
  expect(await shift(page), 'nothing moves while it ticks').toBeLessThan(0.001);
});

test('countdown: seconds only in the final hour, then expiry on time', async ({ page }) => {
  await setClock(page, DEADLINE - 61 * MIN);
  await page.goto(`${VIEW}sp-bar`);
  await page.clock.pauseAt(DEADLINE - 60 * MIN - 5_000);
  const seconds = bar(page, 'seconds').locator('[data-value]');
  await expect(seconds).toHaveText('1h 1m');
  await page.clock.runFor(10_000);
  await expect(seconds).toHaveText('59m 55s');
  await page.clock.runFor(1_000);
  await expect(seconds).toHaveText('59m 54s');
  await expect(bar(page, 'hide').locator('[data-value]')).toHaveText('1h 0m');

  await page.clock.pauseAt(DEADLINE - 1_000);
  await expect(bar(page, 'hide')).toBeVisible();
  await expect(bar(page, 'message')).toContainText('Message bar.');
  await page.clock.runFor(1_000);
  await expect(bar(page, 'message')).toContainText('Orders now ship Monday.');
  await expect(bar(page, 'message').locator('[data-message]')).toBeVisible();
  await expect(bar(page, 'message').locator('[data-timer]')).toHaveCount(0);
  await page.clock.runFor(300);
  await expect(bar(page, 'hide')).toBeHidden();
  await page.clock.runFor(60 * MIN);
  await expect(bar(page, 'hide'), 'it never comes back').toBeHidden();
});

test('countdown: loaded after the deadline, the bar is never drawn and nothing moves', async ({
  page,
}) => {
  await setClock(page, DEADLINE + 1_000);
  await watchShift(page);
  // Without the module, only the inline guard can have hidden the bars.
  await page.route(/sp-announcement-countdown\.js/, (route) => route.abort());
  await page.goto(`${VIEW}sp-bar`);
  for (const id of ['hide', 'message', 'days', 'seconds', 'none', 'zone', 'badzone']) {
    await expect(bar(page, id), id).toBeHidden();
  }
  await expect(bar(page, 'plain')).toBeVisible();
  expect(await shift(page)).toBeLessThan(0.001);
  const guards = await page
    .locator('main sp-countdown > script')
    .evaluateAll((els) => els.map((el) => new TextEncoder().encode(el.outerHTML).length));
  expect(guards.length).toBeGreaterThan(5);
  expect(Math.max(...guards), 'inline guard under 400 bytes').toBeLessThan(400);
});

const DAY = 1440 * MIN;
test('countdown with several dates: next one, change-over, last one', async ({ page }) => {
  // The fixture lists them out of order, with one line that is not a date and one without a time.
  await setClock(page, DEADLINE - 5_000);
  await page.goto(`${VIEW}sp-bar`);
  await page.clock.pauseAt(DEADLINE - 1_000);
  const list = bar(page, 'list');
  await expect(list).toContainText('Opens Fri 15 Jun, 10:00 am. Bring boxes.');
  await page.clock.runFor(1_000);
  await expect(list).toContainText('Opens Fri 6 Jul, 9:30 am. Bring boxes.');
  await expect(list.locator('[data-value]')).toHaveText('20d 23h 30m');
  await expect(list.locator('[data-value]')).toHaveAttribute(
    'aria-label',
    'Opens Fri, Jul 6, 9:30 AM EDT',
  );
});

test('countdown with several dates: a cached page opens on the right one, without a jump', async ({
  page,
}) => {
  await setClock(page, DEADLINE + 30 * DAY); // 15 July: two of the three dates are past
  await watchShift(page);
  await page.route(/sp-announcement-countdown\.js/, (route) => route.abort());
  await page.goto(`${VIEW}sp-bar`);
  await expect(bar(page, 'list')).toContainText('Opens Fri 2 Nov, 10:00 am. Bring boxes.');
  expect(await shift(page)).toBeLessThan(0.001);
});

test('countdown with several dates: after the last one the bar is gone', async ({ page }) => {
  // 2 November 2035, 10:00 New York is still summer time: 14:00 UTC.
  await setClock(page, Date.UTC(2035, 10, 2, 13, 59, 50));
  await page.goto(`${VIEW}sp-bar`);
  await expect(bar(page, 'list')).toContainText('Fri 2 Nov');
  await page.clock.runFor(15_000);
  await expect(bar(page, 'list')).toContainText('No more openings this year.');
  await page.reload();
  await expect(bar(page, 'list')).toBeHidden();
});

test('countdown: a dismissed date stays away, the next date shows again', async ({ page }) => {
  await setClock(page, DEADLINE - DAY);
  await page.goto(`${VIEW}sp-bar`);
  await bar(page, 'list').getByRole('button', { name: 'Dismiss announcement' }).click();
  await page.reload();
  await expect(bar(page, 'list')).toBeHidden();
  await page.clock.setSystemTime(DEADLINE + DAY);
  await page.reload();
  await expect(bar(page, 'list')).toContainText('Fri 6 Jul');
});

test('countdown: pauses while the tab is hidden, catches up when shown', async ({ page }) => {
  await setClock(page, DEADLINE - 30 * MIN);
  await page.goto(`${VIEW}sp-bar`);
  const value = bar(page, 'hide').locator('[data-value]');
  await expect(value).toHaveText(/m$/);
  const setHidden = (/** @type {boolean} */ hidden) =>
    page.evaluate((h) => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: h });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  await setHidden(true);
  const before = await value.textContent();
  await page.clock.runFor(10 * MIN);
  await expect(value).toHaveText(before ?? '');
  await setHidden(false);
  await expect(value).not.toHaveText(before ?? '');
});

test('countdown: dismissal lasts for the session, without a flash', async ({ page }) => {
  await page.goto(`${VIEW}sp-bar`);
  const button = bar(page, 'seconds').getByRole('button', { name: 'Dismiss announcement' });
  const box = await button.boundingBox();
  expect(Math.min(box?.width ?? 0, box?.height ?? 0)).toBeGreaterThanOrEqual(44);
  await button.click();
  await expect(bar(page, 'seconds')).toBeHidden();
  await page.route(/sp-announcement-countdown\.js/, (route) => route.abort());
  await page.reload();
  await expect(bar(page, 'seconds'), 'the guard hides it before the module').toBeHidden();
  await expect(bar(page, 'hide'), 'other bars are untouched').toBeVisible();
});

test('a page without our sections loads none of our scripts or styles', async ({ page }, info) => {
  test.skip(info.project.name !== 'dawn', 'The demo theme has the bar on every page');
  /** @type {string[]} */
  const ours = [];
  page.on('request', (r) => /\/sp-[\w-]+\.(js|css)/.test(r.url()) && ours.push(r.url()));
  await page.goto('/');
  expect(ours).toEqual([]);
});
