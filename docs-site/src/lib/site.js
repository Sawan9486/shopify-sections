import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { ROOT } from '../../../scripts/lib/env.mjs';

/** A link inside the site, under whatever base path it is built for. @param {string} to */
export const link = (to) => `${import.meta.env.BASE_URL.replace(/\/$/, '')}${to}`;

/** Where the code is. */
export const REPO = 'https://github.com/Sawan9486/shopify-sections';

/** The six section pages, in order. */
export const sections = Object.entries(
  import.meta.glob('../content/sections/*.md', { eager: true }),
)
  .map(([file, page]) => ({
    ...page.frontmatter,
    slug: path.basename(file, '.md'),
    href: link(`/sections/${path.basename(file, '.md')}/`),
    Content: page.Content,
  }))
  .sort((a, b) => a.order - b.order);

/** Gzipped size of a section's script as merchants get it. @param {string} section */
export function scriptSize(section) {
  const file = path.join(ROOT, 'pack/assets', `${section}.js`);
  return existsSync(file) ? gzipSync(readFileSync(file)).length : 0;
}

/** @param {number} bytes */
export const kb = (bytes) => (bytes ? `${(bytes / 1024).toFixed(1)} KB` : 'none');

/** @type {{ file: string, use: string, author: string, source: string, licence: string }[]} */
export const credits = JSON.parse(
  readFileSync(path.join(ROOT, 'store-data/credits.json'), 'utf8'),
).images;
