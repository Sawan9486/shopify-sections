// Before any test: make sure each preview is up and not stuck on the password page,
// and start every project from an empty cart. Per-test clearing is in fixtures.js.
import { request } from '@playwright/test';

/** @param {import('@playwright/test').FullConfig} config */
export default async function globalSetup(config) {
  const projects = config.projects.filter(
    (p) => !process.env.PW_PROJECT || p.name === process.env.PW_PROJECT,
  );
  for (const project of projects) {
    const baseURL = project.use.baseURL;
    const ctx = await request.newContext({ baseURL });
    try {
      const res = await ctx.get('/', { maxRedirects: 5 }).catch(() => null);
      if (!res) {
        throw new Error(
          `${project.name}: nothing answers at ${baseURL}. Start it with pnpm dev:${project.name}.`,
        );
      }
      if (new URL(res.url()).pathname.startsWith('/password')) {
        throw new Error(
          `${project.name}: the preview redirects to /password. Check SHOPIFY_STOREFRONT_PASSWORD, ` +
            'then restart the preview: the CLI can lose its store session.',
        );
      }
      await ctx.post('/cart/clear.js');
    } finally {
      await ctx.dispose();
    }
  }
}
