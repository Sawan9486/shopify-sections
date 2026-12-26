// Shared test object: every test's page starts with an empty cart.
// It wraps the built-in `page` fixture, so specs need no extra hook.
import { test as base, expect } from '@playwright/test';

// E2E_PACE_MS=2000 leaves that long between requests to the store: it answers 429 when rushed.
const PACE = Number(process.env.E2E_PACE_MS) || 0;
let last = 0;
/**
 * @template {any[]} A, R
 * @param {(...args: A) => Promise<R>} fn
 * @returns {(...args: A) => Promise<R>}
 */
const paced =
  (fn) =>
  async (...args) => {
    const wait = last + PACE - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
    return fn(...args);
  };

export const test = base.extend({
  page: async ({ page }, use) => {
    if (PACE) {
      page.goto = paced(page.goto.bind(page));
      page.request.get = paced(page.request.get.bind(page.request));
      page.request.post = paced(page.request.post.bind(page.request));
    }
    // Shopify's own visitor-tracking call. Its answer can carry a new session cookie, and the
    // preview keeps one session for everybody: it takes that cookie over, loses its access to
    // the password-protected store, and every page after that answers 401 or /password.
    await page.route(/\/api\/[^/]+\/graphql\.json\?_y=/, (route) => route.abort());
    // Goes through the page's own context, so the cart cookie is the one the test uses.
    const res = await page.request.post('/cart/clear.js');
    expect(res.ok(), '/cart/clear.js should succeed').toBe(true);
    await use(page);
  },
});

/**
 * Text that takes focus from a script only (a dialog's title) shows no ring, also where the browser
 * counts it as :focus-visible. Safari does after a tap; here the keyboard brings it about.
 * @param {import('@playwright/test').Locator} text
 */
export async function expectNoRing(text) {
  await expect(text).toBeFocused();
  const seen = await text.evaluate((el) => {
    const { outlineStyle, boxShadow } = getComputedStyle(el);
    return { focusVisible: el.matches(':focus-visible'), outlineStyle, boxShadow };
  });
  expect(seen).toEqual({ focusVisible: true, outlineStyle: 'none', boxShadow: 'none' });
}

export { expect };
