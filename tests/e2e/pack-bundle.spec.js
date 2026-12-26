// The bundle builder, the same tests in Dawn and in the demo theme.
// page.sp-bundle: one of each piece. page.sp-bundle-many: the same piece may repeat.
// The store's own automatic discount (15% from three pieces) is live, so totals are checked
// against the real cart.
import AxeBuilder from '@axe-core/playwright';
import { test, expect, expectNoRing } from './fixtures.js';

const VIEW = `${process.env.BASE_PAGE_PATH || '/pages/contact'}?view=`;
const isDawn = () => test.info().project.name === 'dawn';

/** @param {import('@playwright/test').Page} page */
const parts = (page) => ({
  builder: page.locator('sp-bundle-builder'),
  /** @param {string} handle */
  card: (handle) => page.locator(`[data-product="${handle}"]`),
  count: page.locator('[data-count]'),
  add: page.locator('sp-bundle-builder [data-add]'),
  status: page.locator('sp-bundle-builder [data-status]'),
  slots: page.locator('[data-slot][data-picked]'),
  expand: page.locator('[data-expand]'),
});
/** "$16.20", or "$16.20 USD" in a theme that shows the currency. @param {string} amount */
const price = (amount) => new RegExp('^[$]' + amount.replace('.', '[.]') + '( USD)?$');
/** @param {import('@playwright/test').Page} page */
const cart = async (page) => (await page.request.get('/cart.js')).json();
/** @param {import('@playwright/test').Page} page @param {string} handle */
const toggle = (page, handle) => parts(page).card(handle).locator('[data-toggle]');

test('bundle: products, sold-out ones last, sold-out variants off', async ({ page }) => {
  await page.goto(`${VIEW}sp-bundle`);
  const items = page.locator('.sp-bundle__item');
  await expect(items).toHaveCount(7);
  await expect(items.last()).toContainText('Ring Dish');
  await expect(items.last().locator('.sp-bundle__badge')).toHaveText('Sold out');
  await expect(items.last().locator('button, select')).toHaveCount(0);
  const { card } = parts(page);
  const tenmoku = card('everyday-mug').locator('option', { hasText: 'Tenmoku' });
  await expect(tenmoku).toHaveText('Tenmoku (sold out)');
  await expect(tenmoku).toBeDisabled();
  const sizes = await page
    .locator('.sp-bundle__image')
    .evaluateAll((els) => els.map((el) => [el.getAttribute('width'), el.getAttribute('height')]));
  expect(sizes).toHaveLength(7);
  for (const [w, h] of sizes) expect(Number(w) / Number(h)).toBeCloseTo(0.8, 2);
  // No stock numbers in the page: only "enough for a bundle" or fewer.
  const stocks = await page
    .locator('script[data-products]')
    .evaluate((el) =>
      JSON.parse(el.textContent ?? '[]').flatMap((/** @type {any} */ p) =>
        p.variants.map((/** @type {any} */ v) => v.stock),
      ),
    );
  expect(Math.max(...stocks)).toBe(3);
});

test('bundle: pick, fill, remove; the count is announced and the rest switches off', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${VIEW}sp-bundle`);
  const { count, add, slots, card, builder } = parts(page);
  await expect(count).toHaveText('0 of 3 picked');
  await expect(count).toHaveAttribute('aria-live', 'polite');
  await expect(add).toBeDisabled();
  await toggle(page, 'everyday-mug').click();
  await expect(toggle(page, 'everyday-mug')).toHaveAttribute('aria-pressed', 'true');
  await toggle(page, 'cereal-bowl').click();
  await expect(count).toHaveText('2 of 3 picked');
  await expect(builder.locator('[data-saving]'), 'no promise before three').toHaveText(
    price('0.00'),
  );
  // A picked piece follows its own picker.
  await card('everyday-mug').locator('select').selectOption({ label: 'Rutile Blue' });
  await expect(slots.first()).toContainText('Rutile Blue');
  await toggle(page, 'side-plate').click();
  await expect(count).toHaveText('3 of 3 picked');
  await expect(add).toBeEnabled();
  await expect(toggle(page, 'bud-vase'), 'full: nothing more').toBeDisabled();
  await expect(toggle(page, 'side-plate'), 'but picked ones can go').toBeEnabled();
  await expect(builder.locator('[data-subtotal]')).toHaveText(price('108.00'));
  await expect(builder.locator('[data-saving]')).toHaveText(price('16.20'));
  await expect(builder.locator('[data-total]')).toHaveText(price('91.80'));
  await expect(builder).toContainText('You save (est.)');
  await expect(builder).toContainText('Discount applied in cart');

  const remove = page.getByRole('button', { name: 'Remove Cereal Bowl, Shino White' });
  await remove.focus();
  await page.keyboard.press('Enter');
  await expect(count).toHaveText('2 of 3 picked');
  await expect(add).toBeDisabled();
  await expect(toggle(page, 'cereal-bowl')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.sp-bundle__count'), 'focus stays in the tray').toBeFocused();
  await expectNoRing(page.locator('.sp-bundle__count'));
  await expect(slots).toHaveCount(2);
});

test('bundle: the same piece twice, as in the worked example', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${VIEW}sp-bundle-many`);
  const { card, builder, count } = parts(page);
  const mug = card('everyday-mug');
  await mug.locator('[data-more]').click();
  await mug.locator('[data-more]').click();
  await expect(mug.locator('[data-number]')).toHaveText('2');
  await card('bud-vase').locator('[data-more]').click();
  await expect(count).toHaveText('3 of 3 picked');
  await expect(builder.locator('[data-subtotal]')).toHaveText(price('104.00'));
  await expect(builder.locator('[data-saving]')).toHaveText(price('15.60'));
  await expect(builder.locator('[data-total]')).toHaveText(price('88.40'));
  await expect(mug.locator('[data-more]')).toBeDisabled();
  await mug.locator('[data-less]').click();
  await expect(mug.locator('[data-number]')).toHaveText('1');
  await expect(count).toHaveText('2 of 3 picked');
});

test('bundle: one request, one bundle id, and the real cart takes 15% off', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${VIEW}sp-bundle`);
  const { add, status } = parts(page);
  for (const handle of ['everyday-mug', 'cereal-bowl', 'side-plate']) {
    await toggle(page, handle).click();
  }
  /** @type {any[]} */
  const posts = [];
  page.on('request', (r) => {
    if (/\/cart\/add/.test(r.url())) posts.push(r.postDataJSON());
  });
  await add.click();
  if (isDawn()) {
    await expect(page.locator('#cart-notification')).toHaveClass(/active/);
    await expect(status, 'the cart’s own number').toHaveText(
      '3 pieces added. The cart takes off $16.20 USD.',
    );
    await expect(parts(page).count).toHaveText('0 of 3 picked');
  } else {
    await page.waitForURL(/\/cart$/);
    await expect(page.locator('main')).toContainText('Pick any 3');
  }
  expect(posts).toHaveLength(1);
  expect(posts[0].items).toHaveLength(3);
  const data = await cart(page);
  expect(data.item_count).toBe(3);
  const ids = new Set(data.items.map((/** @type {any} */ i) => i.properties._bundle_id));
  expect(ids.size).toBe(1);
  expect([...ids][0]).toBeTruthy();
  expect(data.total_price, '85% to the cent').toBe(Math.round(data.original_total_price * 0.85));
  await page.request.post('/cart/clear.js');
});

test('bundle: a cart without the discount gets no promise', async ({ page }) => {
  test.skip(!isDawn(), 'The demo theme goes to its cart page, which shows the real price');
  await page.goto(`${VIEW}sp-bundle`);
  for (const handle of ['everyday-mug', 'cereal-bowl', 'side-plate']) {
    await toggle(page, handle).click();
  }
  await page.route('**/cart.js', async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    for (const item of data.items) item.total_discount = 0;
    await route.fulfill({ response, json: data });
  });
  await parts(page).add.click();
  await expect(parts(page).status).toHaveText('3 pieces added. The cart shows the final price.');
  await page.request.post('/cart/clear.js');
});

test('bundle: before the discount is entered, the tray promises nothing', async ({ page }) => {
  await page.goto(`${VIEW}sp-bundle-plain`);
  for (const handle of ['everyday-mug', 'cereal-bowl', 'side-plate']) {
    await toggle(page, handle).click();
  }
  const section = page.locator('.sp-bundle-section');
  await expect(parts(page).add).toBeEnabled();
  await expect(section.locator('[data-subtotal]')).toContainText('$108.00');
  await expect(section.locator('[data-saving], [data-total], .sp-bundle__note')).toHaveCount(0);
  await expect(section).not.toContainText(/save|discount|%|est\./i);
});

/** Answer /products/everyday-mug.js as if one glaze had just sold out. */
/** @param {import('@playwright/test').Page} page @param {string} glaze */
const sellOut = (page, glaze) =>
  page.route('**/products/everyday-mug.js', async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    for (const v of data.variants) if (v.title === glaze) v.available = false;
    await route.fulfill({ response, json: data });
  });

test('bundle: a piece that sells out meanwhile is named, the others stay picked', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${VIEW}sp-bundle`);
  const { card, add, status, count, slots } = parts(page);
  await card('everyday-mug').locator('select').selectOption({ label: 'Rutile Blue' });
  for (const handle of ['everyday-mug', 'cereal-bowl', 'side-plate']) {
    await toggle(page, handle).click();
  }
  await sellOut(page, 'Rutile Blue');
  await page.route('**/cart/add.js', (route) =>
    route.fulfill({
      status: 422,
      json: { status: 422, message: 'Cart Error', description: 'already sold out' },
    }),
  );
  await add.click();
  await expect(status).toHaveText('Everyday Mug, Rutile Blue just sold out. Pick 1 more.');
  await expect(status).toHaveAttribute('aria-live', 'polite');
  await expect(count).toHaveText('2 of 3 picked');
  await expect(slots).toHaveCount(2);
  await expect(add).toBeDisabled();
  await expect(add).toHaveText('Add bundle to cart');
  const option = card('everyday-mug').locator('option', { hasText: 'Rutile Blue' });
  await expect(option).toBeDisabled();
  await expect(option).toHaveText('Rutile Blue (sold out)');
  expect((await cart(page)).item_count).toBe(0);
  // One more pick and it can go again.
  await toggle(page, 'bud-vase').click();
  await expect(add).toBeEnabled();
});

test('bundle: whatever got into the cart from a failed try is taken out again', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${VIEW}sp-bundle-many`);
  const { card, add, status, count } = parts(page);
  // Something the shopper already had must stay.
  const mugs = await (await page.request.get('/products/seconds-mug.js')).json();
  await page.evaluate(
    (id) =>
      fetch('/cart/add.js', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, quantity: 1 }),
      }).then((r) => r.status),
    mugs.variants[0].id,
  );
  await card('everyday-mug').locator('[data-more]').click();
  await card('everyday-mug').locator('[data-more]').click();
  await card('cereal-bowl').locator('[data-more]').click();
  // Shopify may add fewer than asked and still answer 200: let only one of the two mugs in.
  await page.route('**/cart/add.js', async (route) => {
    const body = route.request().postDataJSON();
    body.items[0].quantity = 1;
    await route.continue({ postData: JSON.stringify(body) });
  });
  await add.click();
  await expect(status).toHaveText('Everyday Mug, Shino White just sold out. Pick 1 more.');
  await expect(count).toHaveText('2 of 3 picked');
  const left = await cart(page);
  expect(left.items.map((/** @type {any} */ i) => i.handle)).toEqual(['seconds-mug']);
  await page.request.post('/cart/clear.js');
});

test('bundle: no connection says so and keeps the picks', async ({ page }) => {
  await page.goto(`${VIEW}sp-bundle`);
  for (const handle of ['everyday-mug', 'cereal-bowl', 'side-plate']) {
    await toggle(page, handle).click();
  }
  await page.route(/\/cart(\/add)?\.js/, (route) => route.abort());
  await parts(page).add.click();
  await expect(parts(page).status).toHaveText('Something went wrong. Please try again.');
  await expect(parts(page).count).toHaveText('3 of 3 picked');
  await expect(parts(page).add).toBeEnabled();
});

test('bundle: with JavaScript off, plain links and the deal text', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const page = await context.newPage();
  await page.goto(`${VIEW}sp-bundle`);
  await expect(page.locator('.sp-bundle-section')).toContainText('Pick any 3, save 15%');
  await expect(page.locator('.sp-bundle__tray')).toBeHidden();
  await expect(page.locator('.sp-bundle__controls').first()).toBeHidden();
  await page.getByRole('link', { name: 'Everyday Mug' }).first().click();
  await expect(page).toHaveURL(/\/products\/everyday-mug/);
  await context.close();
});

for (const width of [320, 390, 768, 1280, 1440]) {
  test(`bundle at ${width}px: fits, moves nothing, the tray never covers the footer`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.addInitScript(() => {
      const win = /** @type {any} */ (window);
      win.__ours = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const s = /** @type {any} */ (entry);
          const ours = s.sources.some((/** @type {any} */ x) =>
            (x.node?.nodeType === 3 ? x.node.parentElement : x.node)?.closest?.(
              'sp-bundle-builder',
            ),
          );
          if (ours && !s.hadRecentInput) win.__ours += s.value;
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto(`${VIEW}sp-bundle-many`);
    await expect(parts(page).count).toHaveText('0 of 3 picked');
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => /** @type {any} */ (window).__ours)).toBe(0);
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(over).toBeLessThanOrEqual(0);
    const small = await page.evaluate(
      () =>
        [...document.querySelectorAll('sp-bundle-builder :is(button, select)')]
          .filter((el) => el.getClientRects().length)
          .map((el) => el.getBoundingClientRect())
          .filter((r) => Math.min(r.width, r.height) < 43.5).length,
    );
    expect(small, '44px touch targets').toBe(0);
    const { card, expand, slots, add } = parts(page);
    if (width < 990) {
      // The tray stays in reach while the products are on screen, closed to one line.
      await card('everyday-mug').locator('[data-more]').click();
      await expect(add).toBeInViewport();
      await expect(slots.first()).toBeHidden();
      await expand.click();
      await expect(expand).toHaveAttribute('aria-expanded', 'true');
      await expect(slots.first()).toBeVisible();
    }
    await page.evaluate(() => window.scrollTo({ top: 1e6, behavior: 'instant' }));
    await page.waitForTimeout(200);
    const clear = await page.evaluate(() => {
      const tray = document.querySelector('.sp-bundle__tray')?.getBoundingClientRect();
      const footer = document.querySelector('footer')?.getBoundingClientRect();
      return (tray?.bottom ?? 0) <= (footer?.top ?? 0) + 1;
    });
    expect(clear).toBe(true);
  });
}

test('bundle: axe finds nothing serious, empty and with picks', async ({ page }) => {
  await page.goto(`${VIEW}sp-bundle`);
  const bad = async () => {
    const results = await new AxeBuilder({ page }).include('sp-bundle-builder').analyze();
    return results.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`);
  };
  expect(await bad()).toEqual([]);
  await toggle(page, 'everyday-mug').click();
  await toggle(page, 'cereal-bowl').click();
  await page.waitForTimeout(250);
  expect(await bad()).toEqual([]);
});

test('bundle: its script loads only where the section is', async ({ page }) => {
  /** @type {string[]} */
  const ours = [];
  page.on('request', (r) => /sp-bundle-builder/.test(r.url()) && ours.push(r.url()));
  await page.goto('/products/everyday-mug');
  await page.goto('/collections/all');
  expect(ours).toEqual([]);
});
