// The store's real automatic discount, "Pick any 3, save 15%": 15% off products from the
// collection "Pick any 3", from three pieces. Nothing is intercepted here. One request at a
// time, two seconds apart, because the store limits busy visitors.
import { expect, test } from './fixtures.js';

const NAME = 'Pick any 3, save 15%';
const PAUSE = 2000;

test('discount: what the real cart takes off for three, two, mixed and four pieces', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const pause = () => page.waitForTimeout(PAUSE);
  const cart = async () => {
    await pause();
    return (await page.request.get('/cart.js')).json();
  };
  const clear = async () => {
    await pause();
    expect((await page.request.post('/cart/clear.js')).ok()).toBe(true);
  };
  /** @param {number[]} ids */
  const fill = async (ids) => {
    await clear();
    await pause();
    const response = await page.request.post('/cart/add.js', {
      data: { items: ids.map((id) => ({ id, quantity: 1 })) },
    });
    expect(response.ok()).toBe(true);
    return cart();
  };
  /** @param {any} data */
  const names = (data) => [
    ...new Set(
      data.items.flatMap((/** @type {any} */ line) =>
        line.line_level_discount_allocations.map(
          (/** @type {any} */ d) => d.discount_application.title,
        ),
      ),
    ),
  ];
  /** @param {string} label @param {any} data */
  const report = (label, data) =>
    test.info().annotations.push({
      type: label,
      description: `subtotal ${data.original_total_price}, off ${data.total_discount}, total ${data.total_price}, names ${JSON.stringify(names(data))}`,
    });

  // Three through the builder.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/pages/contact?view=sp-bundle');
  /** @type {any[]} */
  const products = await page
    .locator('script[data-products]')
    .evaluate((el) => JSON.parse(el.textContent ?? '[]'));
  /** @param {string} handle @returns {number} */
  const id = (handle) =>
    products.find((p) => p.handle === handle).variants.find((/** @type {any} */ v) => v.available)
      .id;
  for (const handle of ['everyday-mug', 'cereal-bowl', 'side-plate'])
    await page.locator(`[data-product="${handle}"] [data-toggle]`).click();
  await pause();
  const added = page.waitForResponse((r) => /\/cart\/add\.js/.test(r.url()));
  await page.locator('[data-add]').click();
  expect((await added).ok()).toBe(true);
  const three = await cart();
  report('three', three);
  expect(three.item_count).toBe(3);
  expect(three.total_price).toBe(Math.round(three.original_total_price * 0.85));
  expect(names(three)).toEqual([NAME]);
  await pause();
  await page.goto('/cart');
  await expect(page.locator('main')).toContainText(NAME);

  const two = await fill([id('everyday-mug'), id('cereal-bowl')]);
  report('two', two);
  expect(two.item_count).toBe(2);
  expect(two.total_discount).toBe(0);

  await pause();
  const other = await (await page.request.get('/products/noodle-bowl.js')).json();
  expect(products.map((p) => p.handle)).not.toContain('noodle-bowl');
  const otherId = other.variants.find((/** @type {any} */ v) => v.available).id;
  const mixed = await fill([id('everyday-mug'), id('cereal-bowl'), otherId]);
  report('mixed', mixed);
  expect(mixed.item_count).toBe(3);
  expect(mixed.total_discount).toBe(0);

  // The minimum is a minimum: the docs say the fourth piece gets the discount as well.
  const four = await fill(
    ['everyday-mug', 'cereal-bowl', 'side-plate', 'handleless-tumbler'].map(id),
  );
  report('four', four);
  expect(four.item_count).toBe(4);
  for (const line of four.items)
    expect(line.final_line_price, line.product_title).toBe(
      Math.round(line.original_line_price * 0.85),
    );

  await clear();
  expect((await cart()).item_count).toBe(0);
});
