// Size guide and sticky add-to-cart bar, the same tests in Dawn and in the
// demo theme. Dawn uses tests/fixtures/dawn/product.sp-product.json (its own product page plus
// our sections); the demo theme uses its real product page.
import AxeBuilder from '@axe-core/playwright';
import { test, expect, expectNoRing } from './fixtures.js';

const isDawn = () => test.info().project.name === 'dawn';
/** @param {string} handle */
const url = (handle) => `/products/${handle}${isDawn() ? '?view=sp-product' : ''}`;

/** @param {import('@playwright/test').Page} page */
const parts = (page) => ({
  opener: page.locator('[data-size-guide-open]').first(),
  dialog: page.locator('.sp-size-guide__dialog'),
  host: page.locator('sp-sticky-atc'),
  bar: page.locator('.sp-sticky-atc__bar'),
  pick: page.locator('[data-variant-select]'),
  add: page.locator('.sp-sticky-atc [data-add]'),
  status: page.locator('.sp-sticky-atc [data-status]'),
  mainAdd: page.locator('main form [type="submit"][name="add"]').first(),
  mainId: page.locator('main form:has([type="submit"][name="add"]) input[name="id"]').first(),
  quantity: page.locator('main input[name="quantity"]').first(),
});

/** Scroll the main button off the top. @param {import('@playwright/test').Page} page */
async function scrollPast(page) {
  const { mainAdd, bar } = parts(page);
  // Dawn adds its related products while the page scrolls, so the first jump can fall short.
  await expect(async () => {
    await mainAdd.evaluate((el) => {
      window.scrollTo({
        top: window.scrollY + el.getBoundingClientRect().bottom + 200,
        behavior: 'instant',
      });
    });
    await expect(bar).toHaveAttribute('data-shown', '', { timeout: 500 });
  }).toPass({ timeout: 10_000 });
  await page.waitForTimeout(250);
}

// Choose a glaze in the theme's own picker.
/** @param {import('@playwright/test').Page} page @param {string} glaze */
async function pickInMain(page, glaze) {
  const radio = page.locator(`main fieldset input[type="radio"][value="${glaze}"]`).first();
  await radio.evaluate((el) => {
    /** @type {HTMLInputElement} */ (el).click();
  });
}

/** @param {import('@playwright/test').Page} page @param {string} handle */
async function variants(page, handle) {
  const data = await (await page.request.get(`/products/${handle}.js`)).json();
  return /** @type {{ id: number, title: string, available: boolean }[]} */ (data.variants);
}

// ---------- size guide ----------

test('size guide: opens on its title, keeps the keyboard, closes and gives focus back', async ({
  page,
}) => {
  await page.goto(url('everyday-mug'));
  const { opener, dialog } = parts(page);
  await expect(dialog).toBeHidden();
  const width = await page.evaluate(() => document.body.getBoundingClientRect().width);
  await opener.focus();
  const scroll = await page.evaluate(() => window.scrollY);
  await page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();
  const title = dialog.locator('h2');
  await expect(title).toHaveText('Mugs and cups: sizes');
  await expectNoRing(title);
  expect(await dialog.getAttribute('aria-labelledby')).toBe(await title.getAttribute('id'));

  for (let i = 0; i < 8; i++) {
    await page.keyboard.press(i < 5 ? 'Tab' : 'Shift+Tab');
    if (i === 0) {
      const ring = await dialog
        .locator('button:focus-visible')
        .evaluate((el) => getComputedStyle(el).outlineStyle + getComputedStyle(el).boxShadow);
      expect(ring, 'a control keeps its ring').not.toBe('nonenone');
    }
    const inside = await page.evaluate(() => {
      const el = document.activeElement;
      return el === document.body || Boolean(el?.closest('dialog'));
    });
    expect(inside, `step ${i}: focus never reaches the page behind`).toBe(true);
  }
  // The page behind doesn't scroll and doesn't move.
  await page.mouse.move(5, 5);
  await page.mouse.wheel(0, 500);
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => window.scrollY)).toBe(scroll);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
  expect(await page.evaluate(() => document.body.getBoundingClientRect().width)).toBe(width);
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('');

  // Backdrop and close button.
  await opener.click();
  await page.mouse.click(4, 4);
  await expect(dialog).toBeHidden();
  await opener.click();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});

test('size guide: numbers in both systems, remembered, and equal to the product page', async ({
  page,
}) => {
  await page.goto(url('everyday-mug'));
  const { opener, dialog } = parts(page);
  await opener.click();
  const row = dialog.locator('.sp-size-guide__this');
  await expect(row).toHaveCount(1);
  await expect(row.locator('th')).toContainText('Everyday Mug');
  await expect(row.locator('th')).toContainText('This piece');
  // Inches first (a US store).
  await expect(row.locator('td')).toHaveText(['12', '3.7', '3.3', '4.5']);
  await expect(dialog.locator('thead th').nth(1)).toHaveText(/Capacity\s*\(fl oz\)/);
  await dialog.getByRole('radio', { name: 'cm' }).check({ force: true });
  await expect(row.locator('td')).toHaveText(['355', '9.5', '8.5', '11.5']);
  await expect(dialog.locator('thead th').nth(2)).toHaveText(/Height\s*\(cm\)/);
  if (!isDawn()) {
    await expect(page.locator('.product__specs')).toContainText('12 oz (355 ml)');
    await expect(page.locator('.product__specs')).toContainText(
      '9.5 h × 8.5 w, 11.5 w with handle',
    );
  }
  await page.reload();
  await opener.click();
  await expect(row.locator('td')).toHaveText(['355', '9.5', '8.5', '11.5']);
  const table = dialog.locator('table');
  await expect(table.locator('caption')).toHaveText('Mugs and cups');
  expect(await table.locator('thead th[scope="col"]').count()).toBe(5);
  expect(await table.locator('tbody th[scope="row"]').count()).toBe(5);
  expect(await table.evaluate((el) => getComputedStyle(el).fontVariantNumeric)).toBe(
    'tabular-nums',
  );
});

test('size guide: every size of a piece that comes in several is marked', async ({ page }) => {
  await page.goto(url('bud-vase'));
  const { opener, dialog } = parts(page);
  await opener.click();
  await expect(dialog.locator('.sp-size-guide__this th')).toHaveText([
    /Bud Vase, Short/,
    /Bud Vase, Tall/,
  ]);
});

test('size guide: a product without one shows no trigger at all', async ({ page }) => {
  await page.goto(url('pour-over-dripper'));
  await expect(page.locator('main h1').first()).toContainText('Pour-Over Dripper');
  await expect(
    page.locator('[data-size-guide-open], sp-size-guide, dialog.sp-size-guide__dialog'),
  ).toHaveCount(0);
});

test('size guide: a metafield that is not a guide prints nothing', async ({ page }) => {
  test.skip(!isDawn(), 'The fixture with a wrong metafield is on the Dawn page');
  await page.goto(url('everyday-mug'));
  await expect(page.locator('[id$="__no-guide"]')).toHaveCount(1);
  expect((await page.locator('[id$="__no-guide"]').innerHTML()).trim()).toBe('');
});

// Both guides have five columns. "fl oz" makes the imperial heads the wider ones.
for (const width of [320, 360, 375, 390, 412, 430, 768, 1440]) {
  test(`size guide at ${width}px: every column fits, or a shade shows there is more`, async ({
    page,
  }) => {
    test.slow();
    await page.setViewportSize({ width, height: 700 });
    for (const handle of ['everyday-mug', 'footed-planter']) {
      await page.goto(url(handle));
      const { opener, dialog } = parts(page);
      await opener.click();
      const frame = dialog.locator('.sp-size-guide__frame');
      for (const unit of ['imperial', 'metric']) {
        await dialog.locator(`input[value="${unit}"]`).check();
        const m = await dialog.evaluate((el) => {
          const scroller = /** @type {HTMLElement} */ (
            el.querySelector('.sp-size-guide__scroller')
          );
          const box = el.getBoundingClientRect();
          const cells = [...scroller.querySelectorAll('th, td, .sp-size-guide__tag')];
          return {
            page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            dialog: el.scrollWidth - el.clientWidth,
            left: box.left,
            right: box.right,
            hidden: scroller.scrollWidth - scroller.clientWidth,
            smallest: Math.min(...cells.map((c) => parseFloat(getComputedStyle(c).fontSize))),
          };
        });
        const where = `${handle}, ${unit}`;
        expect(m.page, where).toBeLessThanOrEqual(0);
        expect(m.dialog, where).toBeLessThanOrEqual(0);
        expect(m.left, where).toBeGreaterThanOrEqual(0);
        expect(m.right, where).toBeLessThanOrEqual(width);
        expect(m.smallest, `${where}: type size`).toBeGreaterThanOrEqual(14);
        if (width >= 360) expect(m.hidden, `${where}: hidden pixels`).toBeLessThanOrEqual(0);
        await expect
          .poll(() => frame.evaluate((el) => el.hasAttribute('data-more')), `${where}: shade`)
          .toBe(m.hidden > 0);
      }
    }
  });
}

test('size guide: a table that is too wide shows a shade until its end', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto(url('footed-planter'));
  const { opener, dialog } = parts(page);
  await opener.click();
  // As a guide with more columns would be.
  await dialog.locator('table').evaluate((el) => (el.style.minWidth = '520px'));
  const frame = dialog.locator('.sp-size-guide__frame');
  const shade = () => frame.evaluate((el) => getComputedStyle(el, '::after').content);
  await expect(frame).toHaveAttribute('data-more', '');
  expect(await shade()).toBe('""');
  const scroller = dialog.locator('.sp-size-guide__scroller');
  const first = scroller.locator('tbody th').first();
  const before = await first.boundingBox();
  await scroller.evaluate((el) => (el.scrollLeft = 80));
  expect((await first.boundingBox())?.x, 'the first column stays').toBeCloseTo(before?.x ?? 0, 0);
  await expect(frame).toHaveAttribute('data-more', '');
  await scroller.evaluate((el) => (el.scrollLeft = el.scrollWidth));
  await expect(frame).not.toHaveAttribute('data-more');
  expect(await shade()).toBe('none');
});

test('size guide: with JavaScript off the metric table is on the page', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const page = await context.newPage();
  await page.goto(url('everyday-mug'));
  const { opener, dialog, bar } = parts(page);
  await expect(dialog.locator('table')).toBeVisible();
  await expect(dialog.locator('.sp-size-guide__this td').first()).toHaveText('355');
  await expect(opener).toBeHidden();
  await expect(bar, 'the bar needs its script').toBeHidden();
  await context.close();
});

test('axe: nothing serious with the guide open, or with the bar showing', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(url('everyday-mug'));
  /** @param {string} area */
  const bad = async (area) => {
    const results = await new AxeBuilder({ page }).include(area).analyze();
    return results.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`);
  };
  const { opener, dialog } = parts(page);
  await opener.click();
  await page.waitForTimeout(300);
  expect(await bad('.sp-size-guide__dialog')).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await scrollPast(page);
  expect(await bad('sp-sticky-atc')).toEqual([]);
});

// ---------- sticky bar ----------

for (const width of [320, 390, 1440]) {
  test(`bar at ${width}px: hidden first, shows past the button, moves nothing`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.addInitScript(() => {
      const win = /** @type {any} */ (window);
      win.__ours = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const s = /** @type {any} */ (entry);
          if (
            s.sources.some((/** @type {any} */ x) =>
              x.node?.closest?.('sp-sticky-atc, sp-size-guide'),
            )
          )
            win.__ours += s.value;
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto(url('everyday-mug'));
    const { bar, add, mainAdd } = parts(page);
    await expect(bar).toBeHidden();
    await scrollPast(page);
    await expect(bar).toBeVisible();
    // Showing or hiding the bar doesn't change the page's height.
    const heights = await bar.evaluate((el) => {
      const read = () => document.documentElement.scrollHeight;
      const shown = read();
      el.removeAttribute('data-shown');
      const hidden = read();
      el.setAttribute('data-shown', '');
      return [shown, hidden];
    });
    expect(heights[0]).toBe(heights[1]);
    const box = await bar.boundingBox();
    expect(box?.x).toBe(0);
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeCloseTo(800, 0);
    const addBox = await add.boundingBox();
    expect(Math.min(addBox?.width ?? 0, addBox?.height ?? 0)).toBeGreaterThanOrEqual(44);
    const over = await bar.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(over, 'nothing sticks out of the bar').toBeLessThanOrEqual(0);

    // The end of the page: the last line of the footer is above the bar.
    // Dawn loads its related products late, which makes the page longer: go to the end until it
    // stays the end.
    await expect(async () => {
      const before = await page.evaluate(() => {
        window.scrollTo({ top: 1e6, behavior: 'instant' });
        return document.documentElement.scrollHeight;
      });
      await page.waitForTimeout(500);
      expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(before);
    }).toPass({ timeout: 10_000 });
    const gap = await page.evaluate(() => {
      const footers = [...document.querySelectorAll('footer')];
      const end = Math.max(...footers.map((f) => f.getBoundingClientRect().bottom));
      const top = document.querySelector('.sp-sticky-atc__bar')?.getBoundingClientRect().top ?? 0;
      return top - end;
    });
    expect(gap, 'the bar never covers the footer').toBeGreaterThanOrEqual(-0.5);

    await mainAdd.scrollIntoViewIfNeeded();
    await expect(bar).not.toHaveAttribute('data-shown', '');
    await expect(bar).toBeHidden();
    expect(await page.evaluate(() => /** @type {any} */ (window).__ours)).toBe(0);
  });
}

test('bar: follows the main form (glaze, price, quantity, sold out)', async ({ page }) => {
  const list = await variants(page, 'everyday-mug');
  const id = (/** @type {string} */ title) => String(list.find((v) => v.title === title)?.id);
  await page.goto(url('everyday-mug'));
  const { pick, add, mainId, quantity, host } = parts(page);
  await pickInMain(page, 'Rutile Blue');
  await expect(mainId).toHaveValue(id('Rutile Blue'));
  await expect(pick).toHaveValue(id('Rutile Blue'));
  await expect(host.locator('[data-price]')).toHaveText(/^\$38\.00( USD)?$/);
  await expect(host.locator('[data-quantity]')).toBeHidden();
  await quantity.fill('3');
  await quantity.blur();
  await expect(host.locator('[data-quantity]')).toHaveText('× 3');

  // Tenmoku is sold out.
  await pickInMain(page, 'Tenmoku');
  await expect(pick).toHaveValue(id('Tenmoku'));
  await expect(add).toHaveText('Sold out');
  await expect(add).toBeDisabled();
  await expect(add).toHaveAttribute('aria-disabled', 'true');
  await pickInMain(page, 'Shino White');
  await expect(add).toHaveText('Add to cart');
  await expect(add).toBeEnabled();
});

test('bar: its picker changes the main form and the address, and stays in hand', async ({
  page,
}) => {
  const list = await variants(page, 'everyday-mug');
  const oat = list.find((v) => v.title === 'Speckled Oat');
  const tenmoku = list.find((v) => v.title === 'Tenmoku');
  await page.goto(url('everyday-mug'));
  await scrollPast(page);
  const { pick, mainId, mainAdd, add, bar } = parts(page);
  await expect(pick.locator('option', { hasText: 'Tenmoku' })).toHaveText('Tenmoku (sold out)');
  const top = await page.evaluate(() => window.scrollY);
  await pick.focus();
  await pick.selectOption({ label: 'Speckled Oat' });
  await expect(mainId).toHaveValue(String(oat?.id));
  await expect(page).toHaveURL(new RegExp(`variant=${oat?.id}`));
  await expect(
    page.locator('main fieldset input[type="radio"][value="Speckled Oat"]').first(),
  ).toBeChecked();
  await page.waitForTimeout(600);
  await expect(bar, 'the bar is still there').toBeVisible();
  await expect(pick, 'and so is the focus').toBeFocused();
  expect(Math.abs((await page.evaluate(() => window.scrollY)) - top)).toBeLessThan(3);

  await pick.selectOption({ label: 'Tenmoku (sold out)' });
  await expect(mainId).toHaveValue(String(tenmoku?.id));
  await expect(mainAdd).toBeDisabled();
  await expect(add).toBeDisabled();
  await expect(add).toHaveText('Sold out');
});

test('bar: two options (size and glaze) stay in step', async ({ page }) => {
  const list = await variants(page, 'bud-vase');
  const tall = list.find((v) => v.title === 'Tall / Rutile Blue');
  await page.goto(url('bud-vase'));
  await scrollPast(page);
  const { pick, mainId, host } = parts(page);
  await pick.selectOption({ label: 'Tall / Rutile Blue' });
  await expect(mainId).toHaveValue(String(tall?.id));
  await expect(host.locator('[data-price]')).toHaveText(/^\$34\.00( USD)?$/);
  await expect(page.locator('main fieldset input[value="Tall"]').first()).toBeChecked();
});

test('bar: absent when every variant is sold out, no picker for a single one', async ({ page }) => {
  await page.goto(url('ring-dish'));
  await expect(page.locator('main h1').first()).toContainText('Ring Dish');
  await expect(page.locator('sp-sticky-atc')).toHaveCount(0);
  await page.goto(url('seconds-mug'));
  await scrollPast(page);
  const { pick, add, host } = parts(page);
  await expect(pick).toHaveCount(0);
  await expect(host).toContainText('Mixed glazes');
  await expect(add).toBeEnabled();
});

test('bar: adds the variant and quantity on show, then the cart updates', async ({ page }) => {
  await page.goto(url('everyday-mug'));
  const { pick, add, quantity } = parts(page);
  await scrollPast(page);
  await pick.selectOption({ label: 'Rutile Blue' });
  await expect(add).toBeEnabled();
  // After the glaze: Dawn puts its quantity back to 1 when the variant changes.
  await quantity.fill('2');
  await quantity.blur();
  await expect(page.locator('.sp-sticky-atc [data-quantity]')).toHaveText('× 2');
  await scrollPast(page);
  await page.evaluate(() => {
    document.addEventListener('section-pack:cart:added', (event) => {
      const { items } = /** @type {CustomEvent} */ (event).detail;
      sessionStorage.setItem('added', items[0].variant_title);
    });
  });
  await add.click();
  if (isDawn()) {
    // Dawn's own notification opens and its cart bubble counts.
    await expect(page.locator('#cart-notification')).toHaveClass(/active/);
    await expect(page.locator('#cart-notification')).toContainText('Everyday Mug');
    await expect(page.locator('#cart-icon-bubble')).toContainText('2');
    await expect(add).toHaveText('Add to cart');
  } else {
    await page.waitForURL(/\/cart$/);
  }
  expect(await page.evaluate(() => sessionStorage.getItem('added'))).toBe('Rutile Blue');
  const cart = await (await page.request.get('/cart.js')).json();
  expect(cart.items.map((/** @type {any} */ i) => [i.variant_title, i.quantity])).toEqual([
    ['Rutile Blue', 2],
  ]);
  await page.request.post('/cart/clear.js');
});

test('bar: a refusal is shown in plain words and the button works again', async ({ page }) => {
  await page.goto(url('everyday-mug'));
  await scrollPast(page);
  const { add, status, pick } = parts(page);
  const words = "The product 'Everyday Mug - Shino White' is already sold out.";
  /** @type {any} */
  let answer = {
    status: 422,
    contentType: 'application/json',
    body: JSON.stringify({ status: 422, message: 'Cart Error', description: words }),
  };
  let sent = 0;
  await page.route('**/cart/add.js', (route) => {
    sent++;
    return answer ? route.fulfill(answer) : route.abort();
  });
  await expect(status).toHaveAttribute('aria-live', 'polite');
  await add.click();
  await expect(status).toHaveText(words);
  await expect(add).toBeEnabled();
  await expect(add).toHaveText('Add to cart');
  await expect(add).not.toHaveAttribute('aria-disabled', 'true');

  answer = { status: 429, contentType: 'text/html', body: '<html>Too many requests</html>' };
  await add.click();
  await expect(status).toHaveText('The shop is busy. Wait a moment and try again.');
  answer = null; // no connection
  await add.click();
  await expect(status).toHaveText('Something went wrong. Please try again.');
  expect(sent).toBe(3);
  await pick.selectOption({ label: 'Rutile Blue' });
  await expect(status, 'a new choice clears the message').toHaveText('');
});

test('bar: focus is never under it', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto(url('everyday-mug'));
  await scrollPast(page);
  // Walk with the keyboard from the end of the product area through the page.
  await page.locator('main form [type="submit"][name="add"]').first().focus();
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(60);
    const clear = await page.evaluate(() => {
      const el = document.activeElement;
      const box = document.querySelector('.sp-sticky-atc__bar');
      if (!el || el === document.body || !box?.hasAttribute('data-shown') || box.contains(el))
        return 'clear';
      const r = el.getBoundingClientRect();
      // What is painted on the element's lower edge? (Position alone isn't enough: hCaptcha's
      // notice in Dawn is fixed over the bar.)
      const y = Math.min(r.bottom - 2, window.innerHeight - 2);
      const painted = document.elementFromPoint(r.left + r.width / 2, y);
      const tall = r.height > window.innerHeight - /** @type {HTMLElement} */ (box).offsetHeight;
      return tall || !painted || !box.contains(painted)
        ? 'clear'
        : `${el.outerHTML.slice(0, 160)} is under the bar`;
    });
    expect(clear, `Tab ${i + 1}`).toBe('clear');
  }
});

test('bar: a cookie banner or cart notice stays on top of it', async ({ page }) => {
  await page.goto(url('everyday-mug'));
  await scrollPast(page);
  const { bar } = parts(page);
  const over = await bar.evaluate((el) => {
    const notice = document.createElement('div');
    notice.style.cssText = 'position:fixed;inset:auto 0 0 0;height:60px;z-index:10;background:red';
    notice.textContent = 'We use cookies.'; // Dawn hides empty divs
    document.body.append(notice);
    const r = el.getBoundingClientRect();
    return document.elementFromPoint(r.left + 50, r.bottom - 20) === notice;
  });
  expect(over).toBe(true);
});

test('bar: phone safe area, and no slide under reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(url('everyday-mug'));
  const client = await page.context().newCDPSession(page);
  await client.send(/** @type {any} */ ('Emulation.setSafeAreaInsetsOverride'), {
    insets: { bottom: 34 },
  });
  await scrollPast(page);
  const m = await parts(page).bar.evaluate((el) => ({
    pad: getComputedStyle(el).paddingBottom,
    end: getComputedStyle(document.body).paddingBottom,
    height: el.getBoundingClientRect().height,
    slide: Math.max(...getComputedStyle(el).transitionDuration.split(',').map(parseFloat)),
  }));
  expect(m.pad).toBe('34px');
  expect(parseFloat(m.end), 'the page keeps at least the bar free').toBeGreaterThanOrEqual(
    m.height,
  );
  expect(m.slide).toBeLessThanOrEqual(0.01);
});

test('product scripts load on product pages only', async ({ page }) => {
  /** @type {string[]} */
  const ours = [];
  page.on('request', (r) => {
    const m = /\/(sp-(?:size-guide|sticky-atc)\.\w+)/.exec(r.url());
    if (m) ours.push(m[1]);
  });
  await page.goto('/collections/all');
  expect(ours).toEqual([]);
  await page.goto(url('everyday-mug'));
  expect([...new Set(ours)].sort()).toEqual([
    'sp-size-guide.css',
    'sp-size-guide.js',
    'sp-sticky-atc.css',
    'sp-sticky-atc.js',
  ]);
});
