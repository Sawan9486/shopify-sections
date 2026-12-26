// The demo theme's pages, witherod only.
// Pages that are not in the admin yet are reached with ?view= on an existing page (the
// admin can only assign templates of the live theme). Product checks need
// the CSV import and skip until /products/everyday-mug exists.
import { mkdirSync, readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { test, expect, expectNoRing } from './fixtures.js';
import { zonedWallTimeToUtc } from './wall-time.js';

const BASE_PAGE = process.env.BASE_PAGE_PATH || '/pages/contact';
const PAGES = {
  home: '/',
  collection: '/collections/all',
  cart: '/cart',
  notfound: '/pages/this-page-cracked',
  page: BASE_PAGE,
  studio: `${BASE_PAGE}?view=studio`,
  faq: `${BASE_PAGE}?view=faq`,
  bundle: `${BASE_PAGE}?view=bundle`,
};
const WIDTHS = [375, 768, 1280, 1440];

test.beforeEach(() => {
  test.skip(test.info().project.name !== 'witherod', 'These are the demo theme pages');
});
test.beforeAll(() => mkdirSync('test-results/pages', { recursive: true }));

/** @param {import('@playwright/test').Page} page */
async function settle(page) {
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += window.innerHeight / 2) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 80));
    }
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(300);
}

for (const [name, path] of Object.entries(PAGES)) {
  for (const width of WIDTHS) {
    test(`${name} at ${width}px: renders, no sideways scroll, no layout shift`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      // Record layout shifts from the very start, before any script of the page runs.
      await page.addInitScript(() => {
        /** @type {any} */ (window).__cls = 0;
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            const shift = /** @type {any} */ (entry);
            if (!shift.hadRecentInput) /** @type {any} */ (window).__cls += shift.value;
          }
        }).observe({ type: 'layout-shift', buffered: true });
      });
      const res = await page.goto(path);
      expect(res?.status()).toBe(name === 'notfound' ? 404 : 200);
      await settle(page);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, 'page must not scroll sideways').toBeLessThanOrEqual(0);
      const cls = await page.evaluate(() => /** @type {any} */ (window).__cls);
      expect(cls, 'cumulative layout shift').toBeLessThan(0.001);
      if (width === 375 || width === 1440) {
        await page.screenshot({ path: `test-results/pages/${name}-${width}.png`, fullPage: true });
      }
    });
  }

  test(`${name}: axe finds no serious or critical issues`, async ({ page }) => {
    await page.goto(path);
    const results = await new AxeBuilder({ page }).analyze();
    const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([]);
  });
}

test('home: the hero is a left-aligned split, not a centred headline', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const hero = await page.evaluate(() => {
    const h1 = /** @type {HTMLElement} */ (document.querySelector('.home-hero h1'));
    const photo = /** @type {HTMLElement} */ (document.querySelector('.home-hero__photo'));
    const page = /** @type {HTMLElement} */ (document.querySelector('.site-header__inner'));
    return {
      align: getComputedStyle(h1).textAlign,
      h1Left: h1.getBoundingClientRect().left,
      gridLeft: page.getBoundingClientRect().left,
      photoRight: photo.getBoundingClientRect().right,
      viewport: document.documentElement.clientWidth,
      ratio: photo.getBoundingClientRect().width / photo.getBoundingClientRect().height,
    };
  });
  expect(hero.align).not.toBe('center');
  expect(Math.round(hero.h1Left)).toBe(Math.round(hero.gridLeft));
  expect(Math.round(hero.photoRight), 'photo bleeds to the viewport edge').toBe(hero.viewport);
  expect(hero.ratio).toBeCloseTo(0.8, 2);
});

for (const width of WIDTHS) {
  test(`collection at ${width}px: the how-we-glaze photo lines up with the card photos`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(PAGES.collection);
    const m = await page.evaluate(() => {
      const note = /** @type {HTMLElement} */ (document.querySelector('.collection__note .photo'));
      const n = note.getBoundingClientRect();
      const cards = [...document.querySelectorAll('.collection__grid .product-card__media')].map(
        (el) => el.getBoundingClientRect(),
      );
      // Card photos beside the note (on 2 columns the note fills its row, so there are none).
      const beside = cards.filter((r) => Math.abs(r.top - n.top) < 1).map((r) => r.bottom);
      return { height: n.height, bottom: n.bottom, cardHeight: cards[0].height, beside };
    });
    expect(Math.abs(m.height - m.cardHeight), 'same height as a 4:5 card photo').toBeLessThan(1);
    if (width >= 1024) expect(m.beside.length, 'a card photo shares the row').toBeGreaterThan(0);
    for (const bottom of m.beside) expect(Math.abs(bottom - m.bottom)).toBeLessThan(1);
  });
}

test('header at 375: the menu dialog opens, keeps focus and gives it back', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto('/');
  const button = page.locator('.site-header__menu-button');
  await expect(page.locator('.site-header__nav')).toBeHidden();
  await button.focus();
  await page.keyboard.press('Enter');
  const dialog = page.locator('#MenuDialog');
  await expect(dialog).toBeVisible();
  await expectNoRing(page.locator('#MenuDialogTitle'));
  await page.waitForTimeout(250);
  await page.screenshot({ path: 'test-results/pages/menu-375.png' });
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(button).toBeFocused();
});

test('header at 1440: nav inline, next kiln date shown, a line appears on scroll', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.locator('.site-header__nav')).toBeVisible();
  await expect(page.locator('.site-header__menu-button')).toBeHidden();
  await expect(page.locator('.site-header__kiln')).toContainText(
    /Next kiln opening: \w{3} \d+ \w{3}/,
  );
  const header = page.locator('[data-header]');
  await expect(header).not.toHaveClass(/is-scrolled/);
  await page.mouse.wheel(0, 600);
  await expect(header).toHaveClass(/is-scrolled/);
});

test('empty cart: next kiln note and a way to the shop', async ({ page }) => {
  await page.goto('/cart');
  await expect(page.locator('.empty-state')).toContainText(/The next kiln opens \w{3} \d+ \w{3}\./);
  await expect(page.locator('.empty-state a.button')).toHaveAttribute('href', /\/collections\/all/);
});

test('404 renders in the theme with search and a link to the shop', async ({ page }) => {
  const res = await page.goto(PAGES.notfound);
  expect(res?.status()).toBe(404);
  await expect(page.locator('h1')).toHaveText('That page cracked in the kiln.');
  await expect(page.locator('.not-found input[type="search"]')).toBeVisible();
  await expect(page.locator('.site-header')).toBeVisible();
  await expect(page.locator('.site-footer')).toBeVisible();
});

test('studio: one --text-3xl pull-quote, hours and the place', async ({ page }) => {
  await page.goto(PAGES.studio);
  await expect(page.locator('.pull-quote__text')).toContainText('Forty mugs in');
  await expect(page.locator('.studio-visit .hours__row')).toHaveCount(5);
  await expect(page.locator('.studio-visit')).toContainText('West Asheville, NC 28806');
  // No map script, iframe or key from the theme (Shopify's preview bar adds its own iframes).
  await expect(page.locator('main iframe')).toHaveCount(0);
  const scripts = await page
    .locator('script[src]')
    .evaluateAll((els) => els.map((el) => /** @type {HTMLScriptElement} */ (el).src));
  expect(scripts.filter((s) => /map|leaflet|openstreetmap|google/i.test(s))).toEqual([]);
});

// ---------- Product page: needs the imported catalogue ----------

/** @param {import('@playwright/test').Page} page */
async function needsProducts(page) {
  const res = await page.request.get('/products/everyday-mug.js');
  test.skip(!res.ok(), 'Products are not imported yet (store-data/products.csv)');
}

test('product: the form posts the variant id to /cart/add', async ({ page }) => {
  await needsProducts(page);
  await page.goto('/products/everyday-mug');
  const form = page.locator('form[data-product-form]');
  await expect(form).toHaveAttribute('action', /\/cart\/add$/);
  await expect(form).toHaveAttribute('method', 'post');
  await expect(form.locator('input[name="id"]')).toHaveValue(/^\d+$/);
});

test('product: the size spec names its unit once, in the label', async ({ page }) => {
  await needsProducts(page);
  await page.goto('/products/everyday-mug');
  const size = page.locator('.product__spec', { hasText: 'Size (cm)' });
  await expect(size.locator('dd')).toHaveText('9.5 h × 8.5 w, 11.5 w with handle');
});

test('collection at 375: the glaze filter scrolls inside its own row', async ({ page }) => {
  await needsProducts(page);
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto(PAGES.collection);
  const m = await page.locator('.collection__filter-list').evaluate((el) => ({
    inner: el.scrollWidth,
    row: el.clientWidth,
    page: document.documentElement.scrollWidth,
  }));
  expect(m.inner, 'the tiles are wider than the row').toBeGreaterThan(m.row);
  expect(m.page, 'the page is not').toBeLessThanOrEqual(375);
});

test('product: a variant change updates price, ?variant=, image and availability', async ({
  page,
}) => {
  await needsProducts(page);
  const data = await (await page.request.get('/products/bud-vase.js')).json();
  await page.goto('/products/bud-vase');
  const idInput = page.locator('form[data-product-form] input[name="id"]');
  const add = page.locator('[data-add-button]');

  await page.locator('label.choice', { hasText: 'Tall' }).click();
  await page.locator('label.swatch', { hasText: 'Rutile Blue' }).click();
  const tallBlue = data.variants.find(
    (/** @type {any} */ v) => v.option1 === 'Tall' && v.option2 === 'Rutile Blue',
  );
  await expect(idInput).toHaveValue(String(tallBlue.id));
  await expect(page).toHaveURL(new RegExp(`variant=${tallBlue.id}`));
  await expect(page.locator('.product [data-price]')).toContainText('$34.00');
  await expect(add).toBeEnabled();

  // Tall / Shino White is sold out: the swatch shows the line and the words, Add to cart is off.
  const shino = page.locator('label.swatch', { hasText: 'Shino White' });
  await expect(shino).toHaveClass(/swatch--sold-out/);
  // aria-disabled but still selectable (DESIGN.md 7): force skips Playwright's enabled check and
  // still sends a real mouse click.
  await shino.click({ force: true });
  await expect(add).toBeDisabled();
  await expect(add).toHaveText('Sold out');
  await expect(shino.locator('.swatch__note')).toBeVisible();

  // Back to Short: Shino White is in stock again at the lower price.
  await page.locator('label.choice', { hasText: 'Short' }).click();
  await expect(shino).not.toHaveClass(/swatch--sold-out/);
  await expect(add).toBeEnabled();
  await expect(page.locator('.product [data-price]')).toContainText('$28.00');
  // The gallery shows the variant's image when the variant has one.
  const shortShino = data.variants.find(
    (/** @type {any} */ v) => v.option1 === 'Short' && v.option2 === 'Shino White',
  );
  if (shortShino.featured_media) {
    await expect(
      page.locator(`.gallery__slide[data-media-id="${shortShino.featured_media.id}"]`),
    ).toHaveClass(/is-current/);
  }
});

test('product: the sold-out Tenmoku mug loads with Add to cart disabled', async ({ page }) => {
  await needsProducts(page);
  const data = await (await page.request.get('/products/everyday-mug.js')).json();
  const tenmoku = data.variants.find((/** @type {any} */ v) => v.option1 === 'Tenmoku');
  await page.goto(`/products/everyday-mug?variant=${tenmoku.id}`);
  await expect(page.locator('label.swatch', { hasText: 'Tenmoku' })).toHaveClass(
    /swatch--sold-out/,
  );
  await expect(page.locator('[data-add-button]')).toBeDisabled();
});

test('cart: Pick any 3 takes 15% off three pieces, none off two', async ({ page }) => {
  test.slow();
  await needsProducts(page);
  /** @param {string} handle */
  const add = async (handle) => {
    await page.goto(`/products/${handle}`);
    await page.locator('[data-add-button]').click();
    await page.waitForURL(/\/cart$/);
  };
  await add('everyday-mug');
  await add('cereal-bowl');
  await expect(page.locator('.cart-line__discount')).toHaveCount(0);
  await add('side-plate');
  await expect(page.locator('.cart-line__discount')).toHaveCount(3);
  const cart = await (await page.request.get('/cart.js')).json();
  expect(cart.total_discount / cart.original_total_price).toBeCloseTo(0.15, 3);
  // The struck price and the price paid must not run together.
  const gap = await page
    .locator('.cart-line .price__compare')
    .first()
    .evaluate((el) => parseFloat(getComputedStyle(el).marginInlineEnd));
  expect(gap).toBeGreaterThanOrEqual(4);
  await page.request.post('/cart/clear.js');
});

/**
 * What a shopper has to reach in the cart: is all of it inside the screen, in the right order?
 * @param {import('@playwright/test').Page} page
 */
const cartLayout = (page) =>
  page.evaluate(() => {
    const log = /** @type {HTMLElement} */ (document.querySelector('.cart__log'));
    const box = log.getBoundingClientRect();
    const cut = [
      ...log.querySelectorAll(
        '.cart-line__thumb, .cart-line__text > *, .stepper, .cart-line__qty > a, .cart-line__price',
      ),
    ]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return !r.width || r.left < box.left - 0.5 || r.right > box.right + 0.5;
      })
      .map((el) => el.className);
    const overlap = [...log.querySelectorAll('.cart-line')].filter((line) => {
      /** @param {string} s */
      const rect = (s) => /** @type {Element} */ (line.querySelector(s)).getBoundingClientRect();
      const [head, step, remove, price] = [
        '.cart-line__item',
        '.stepper',
        '.cart-line__qty > a',
        '.cart-line__price',
      ].map(rect);
      const stacked = step.top >= head.bottom && price.top >= head.bottom;
      const apart = price.left >= Math.max(step.right, remove.right);
      return !stacked || !apart;
    }).length;
    const root = document.documentElement;
    return {
      cut,
      overlap,
      logScroll: log.scrollWidth - log.clientWidth,
      pageScroll: root.scrollWidth - root.clientWidth,
    };
  });
const FITS = { cut: [], overlap: 0, logScroll: 0, pageScroll: 0 };

test('cart on phones: every line is stacked, nothing is cut off, and it stays a table', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await needsProducts(page);
  /** @param {string} handle @param {boolean} [available] @returns {Promise<number>} */
  const variant = async (handle, available = true) => {
    const data = await (await page.request.get(`/products/${handle}.js`)).json();
    return data.variants.find((/** @type {any} */ v) => v.available === available).id;
  };
  /** @param {any[]} items */
  const add = async (items) =>
    expect((await page.request.post('/cart/add.js', { data: { items } })).ok()).toBe(true);
  const mug = await variant('everyday-mug');

  // One line.
  await add([{ id: mug, quantity: 1 }]);
  await page.goto('/cart');
  await expect(page.locator('.cart-line')).toHaveCount(1);
  for (const width of [320, 393, 430]) {
    await page.setViewportSize({ width, height: 850 });
    expect(await cartLayout(page), `one line at ${width}`).toEqual(FITS);
  }

  // A bundle with its discount, the single line, and a piece that is sold out.
  const properties = { _bundle_id: 'test-1' };
  await add([
    ...[mug, await variant('cereal-bowl'), await variant('side-plate')].map((id) => ({
      id,
      quantity: 1,
      properties,
    })),
  ]);
  // Shopify refuses a sold-out piece in a list of items, but takes it on its own as a form post.
  const id = await variant('everyday-mug', false);
  const form = { id, quantity: 1 };
  expect((await page.request.post('/cart/add.js', { form })).ok()).toBe(true);
  await page.goto('/cart');
  await expect(page.locator('.cart-line')).toHaveCount(5);
  await expect(page.locator('.cart-line--grouped')).toHaveCount(3);
  await expect(page.locator('.cart-line--grouped .cart-line__discount')).toHaveCount(3);
  const problem = page.locator('.cart-line__problem');
  await expect(problem).toHaveText('Sold out');
  for (const width of [320, 360, 375, 390, 393, 412, 430]) {
    await page.setViewportSize({ width, height: 850 });
    expect(await cartLayout(page), `five lines at ${width}`).toEqual(FITS);
  }
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    await settle(page);
    await page.screenshot({ path: `test-results/pages/cart-lines-${width}.png`, fullPage: true });
  }

  // Still a table for screen readers, with its column names, at a phone's width.
  await page.setViewportSize({ width: 390, height: 850 });
  const table = page.getByRole('table', { name: 'Cart' });
  await expect(table.getByRole('columnheader')).toHaveText(['Piece', 'Quantity', 'Price']);
  await expect(table.getByRole('row')).toHaveCount(7);
  await expect(table.getByRole('rowheader')).toHaveCount(6);
  await expect(table.getByRole('cell')).toHaveCount(10);
  const axe = await new AxeBuilder({ page }).include('.cart').analyze();
  const bad = axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => v.id)).toEqual([]);

  // A long name, a word without a break, a long message and a large price.
  await page.evaluate(() => {
    /** @param {string} s @param {string} text */
    const set = (s, text) =>
      document.querySelectorAll(s).forEach((el) => {
        el.textContent = text;
      });
    set('.cart-line__title', 'Handleless Tumbler for a Very Long Studio Breakfast, Second Edition');
    set('.cart-line:last-child .cart-line__title', 'Donaudampfschifffahrtsgesellschaftskapitän');
    set('.cart-line__problem', 'Only 10 items were added to your cart due to availability.');
    set('.cart-line .price__compare', '$12,345.00');
  });
  for (const width of [320, 360, 393, 430]) {
    await page.setViewportSize({ width, height: 850 });
    expect(await cartLayout(page), `long names at ${width}`).toEqual(FITS);
  }
  await page.screenshot({ path: 'test-results/pages/cart-long-430.png', fullPage: true });
  for (const width of [640, 768, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    const { cut, logScroll, pageScroll } = await cartLayout(page);
    expect({ cut, logScroll, pageScroll }, `long names at ${width}`).toEqual({
      cut: [],
      logScroll: 0,
      pageScroll: 0,
    });
  }
  await expect(page.locator('.cart-line').first()).toHaveCSS('display', 'table-row');
  await page.request.post('/cart/clear.js');
});

for (const width of [375, 1440]) {
  test(`product at ${width}px: screenshot, no sideways scroll`, async ({ page }) => {
    await needsProducts(page);
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/products/everyday-mug');
    await settle(page);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `test-results/pages/product-${width}.png`, fullPage: true });
  });
}

// ---------- Line breaks and the pack sections in place ----------

const LINE_WIDTHS = [320, 375, 390, 768, 1280, 1440];
const LINE_PAGES = { ...PAGES, product: '/products/everyday-mug' };
for (const name of ['home', 'studio', 'notfound', 'faq', 'bundle', 'collection', 'product']) {
  test(`${name}: heading and quote lines end well (no small word, no lone last word)`, async ({
    page,
  }) => {
    await page.goto(LINE_PAGES[/** @type {keyof typeof LINE_PAGES} */ (name)]);
    for (const width of LINE_WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(() => document.fonts.ready);
      const bad = await page.evaluate(() => {
        const small = /^(a|an|and|by|for|from|in|of|or|the|to|we|with)$/i;
        /** @type {string[]} */
        const found = [];
        const picked =
          'main h1, main h2, main h3, blockquote, .sp-trust-badges__heading, .sp-countdown__message';
        for (const el of document.querySelectorAll(picked)) {
          const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          /** @type {{ word: string, y: number } | null} */
          let last = null;
          let words = 0;
          let lines = 0;
          let onLine = 0;
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            for (const m of (node.textContent ?? '').matchAll(/\S+/g)) {
              const range = document.createRange();
              range.setStart(node, m.index);
              range.setEnd(node, m.index + m[0].length);
              const rects = [...range.getClientRects()];
              if (!rects.length) continue;
              if (Math.abs(rects[0].y - rects[rects.length - 1].y) > 4)
                found.push(`split word: ${m[0]}`);
              const y = rects[0].bottom;
              if (last && Math.abs(y - last.y) > 4 && small.test(last.word)) {
                found.push(`"${last.word} / ${m[0]}" in ${el.textContent?.trim()}`);
              }
              if (!last || Math.abs(y - last.y) > 4) {
                lines++;
                onLine = 0;
              }
              words++;
              onLine++;
              last = { word: m[0], y };
            }
          }
          if (lines > 1 && words > 2 && onLine === 1) {
            found.push(`lone last word in "${el.textContent?.trim()}"`);
          }
        }
        return found;
      });
      expect(bad, `${width}px`).toEqual([]);
    }
  });
}

test('bar and header show the same next opening and change over together', async ({ page }) => {
  const settings = readFileSync('themes/witherod/config/settings_data.json', 'utf8');
  const dates = [...settings.matchAll(/(20\d\d-\d\d-\d\d) 10:00/g)].map((m) => m[1]);
  const utc = (/** @type {string} */ d) =>
    Number(zonedWallTimeToUtc(d, '10:00', 'America/New_York'));
  const coming = dates.filter((d) => utc(d) > Date.now());
  test.skip(coming.length < 3, 'List more openings in the theme settings');
  /** @param {string} d as the theme writes it: "Fri 8 Jan" */
  const text = (d) => {
    const [week, day, month] = new Date(`${d}T00:00:00Z`).toUTCString().replace(',', '').split(' ');
    return `${week} ${Number(day)} ${month}`;
  };
  await page.setViewportSize({ width: 1440, height: 900 });
  // Shopify's own page scripts stay out while the clock is moved (see pack-content.spec.js).
  await page.route(/shopifycloud|\.well-known|\/api\//, (route) => route.abort());
  const bar = page.locator('sp-countdown');
  const line = page.locator('.site-header__kiln');
  // Two openings on: the server still thinks the first is next, as a cached page would.
  await page.clock.install({ time: utc(coming[1]) - 20_000 });
  await page.goto('/');
  await expect(bar).toContainText(`Kiln opening ${text(coming[1])}, 10:00 am Eastern.`);
  await expect(line).toHaveText(`Next kiln opening: ${text(coming[1])}`);
  await page.clock.runFor(25_000);
  await expect(bar).toContainText(`Kiln opening ${text(coming[2])}, 10:00 am Eastern.`);
  await expect(line).toHaveText(`Next kiln opening: ${text(coming[2])}`);
  // After the last one: no bar, no line.
  await page.clock.setSystemTime(utc(dates[dates.length - 1]) + 1000);
  await page.reload();
  await expect(bar).toBeHidden();
  await expect(line).toBeHidden();
});

test('home at 390: the last kiln row runs to the screen edge', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/');
  const m = await page.locator('.product-row__list').evaluate((el) => ({
    left: el.getBoundingClientRect().left,
    right: el.getBoundingClientRect().right,
    card: el.children[0].getBoundingClientRect().left,
    heading: document.querySelector('.product-row h2')?.getBoundingClientRect().left,
    over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }));
  expect([m.left, m.right, m.over]).toEqual([0, 390, 0]);
  expect(m.card).toBe(m.heading);
});

test('studio: the quote takes three full lines on every width', async ({ page }) => {
  await page.goto(PAGES.studio);
  for (const width of LINE_WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    const lines = await page.locator('.pull-quote__text').evaluate((el) => {
      const tops = new Set();
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent?.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const rect of range.getClientRects()) tops.add(Math.round(rect.top));
      }
      return tops.size;
    });
    expect(lines, `${width}px`).toBe(3);
  }
});

for (const width of [320, 360, 375, 390]) {
  test(`phone at ${width}px: name on one line, four glazes in even rows`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/products/everyday-mug');
    const m = await page.evaluate(() => {
      const name = /** @type {HTMLElement} */ (document.querySelector('.site-header__logo span'));
      const range = document.createRange();
      range.selectNodeContents(name);
      const tiles = [...document.querySelectorAll('.swatches .swatch')].map((el) =>
        el.getBoundingClientRect(),
      );
      const labels = [...document.querySelectorAll('.swatch__label')].filter(
        (el) => el.scrollWidth > /** @type {HTMLElement} */ (el.parentElement).clientWidth,
      );
      return {
        nameLines: new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size,
        rows: new Set(tiles.map((r) => Math.round(r.top))).size,
        count: tiles.length,
        smallest: Math.min(...tiles.flatMap((r) => [r.width, r.height])),
        wideLabels: labels.length,
        over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    const rows = width === 320 ? 2 : 1;
    expect(m).toMatchObject({ nameLines: 1, count: 4, rows, wideLabels: 0 });
    expect(m.smallest, '44px touch targets').toBeGreaterThanOrEqual(44);
    expect(m.over).toBeLessThanOrEqual(0);
    const menu = page.getByRole('button', { name: 'Menu' });
    await expect(menu).toBeVisible();
    const box = await menu.boundingBox();
    expect(Math.min(box?.width ?? 0, box?.height ?? 0)).toBeGreaterThanOrEqual(44);
  });
}

test('home at 1440: the studio photo is as tall as the text beside it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const [text, photo] = await Promise.all(
    ['.studio-note__text', '.studio-note__photo'].map((s) => page.locator(s).boundingBox()),
  );
  expect(Math.abs((text?.height ?? 0) - (photo?.height ?? 9))).toBeLessThan(1);
});

test('faq page: ten questions in four groups, and the category links reach them', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(PAGES.faq);
  await expect(page.locator('.sp-faq__item')).toHaveCount(10);
  const targets = await page
    .locator('.faq-shell__nav a')
    .evaluateAll((els) => els.map((a) => (a.getAttribute('href') ?? '').slice(1)));
  expect(targets).toHaveLength(4);
  for (const id of targets) await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
  const json = await page.locator('[data-sp-faq-jsonld]').textContent();
  expect(JSON.parse(json ?? '').mainEntity).toHaveLength(10);
});

test('headings never skip a level, on any page', async ({ page }) => {
  test.slow();
  for (const path of Object.values(LINE_PAGES)) {
    await page.goto(path);
    const levels = await page
      .locator('main :is(h1, h2, h3, h4, h5, h6)')
      .evaluateAll((els) =>
        els.filter((el) => el.getClientRects().length).map((el) => Number(el.tagName[1])),
      );
    expect(levels[0], `${path} starts with its h1`).toBe(1);
    levels.forEach((level, i) => {
      if (i) expect(level - levels[i - 1], `${path}: ${levels.join(' ')}`).toBeLessThanOrEqual(1);
    });
  }
});
