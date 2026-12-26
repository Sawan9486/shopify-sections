// Smoke: each theme's home page answers 200 and has a <main> landmark.
import { test, expect } from './fixtures.js';

test('home page returns 200 and has a <main>', async ({ page }) => {
  const res = await page.goto('/');
  expect(res?.status()).toBe(200);
  expect(new URL(page.url()).pathname).not.toMatch(/^\/password/);
  await expect(page.locator('main')).toHaveCount(1);
});
