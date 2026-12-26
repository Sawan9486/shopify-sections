// Static docs. PUBLIC_DOCS_SITE and PUBLIC_DOCS_BASE let the same build run under a sub-path
// (GitHub Pages) as well as at the root of a host.
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';

process.env.SECTION_PACK_ROOT = fileURLToPath(new URL('..', import.meta.url));

export default defineConfig({
  site: process.env.PUBLIC_DOCS_SITE || 'https://witherod-section-pack.vercel.app',
  base: process.env.PUBLIC_DOCS_BASE || '/',
  trailingSlash: 'always',
  // One small stylesheet for the whole site, so it is worth caching.
  build: { inlineStylesheets: 'never' },
  // Plain code blocks in the page's own colours.
  markdown: { syntaxHighlight: false },
  // Every script and picture stays a file, never inline: the Content-Security-Policy in
  // vercel.json allows files from this site only.
  vite: { build: { assetsInlineLimit: 0 } },
  devToolbar: { enabled: false },
});
