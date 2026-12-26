#!/usr/bin/env node
// Check the built docs site (pnpm docs:build first): every setting of every section is in its
// page, every internal link and file exists, the pages carry one small script and nothing inline, every
// recording is complete with a poster of its own, and the store's password is nowhere in the
// output, except on the demo page when PUBLIC_DEMO_STORE_PASSWORD says so.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { passwordProblems } from './lib/docs-password.mjs';
import { ROOT, loadEnv } from './lib/env.mjs';
import { sectionSchema } from './lib/schema.mjs';
import { sectionNames } from './lib/section-files.mjs';

const dist = path.join(ROOT, 'docs-site/dist');
if (!existsSync(dist)) {
  console.error('docs-site/dist is missing. Run `pnpm docs:build` first.');
  process.exit(1);
}
const base = (process.env.PUBLIC_DOCS_BASE || '/').replace(/\/$/, '');
/** @type {string[]} */
const problems = [];
const files = readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) => path.join(f.parentPath, f.name));
const pages = new Map(
  files.filter((f) => f.endsWith('.html')).map((f) => [f, readFileSync(f, 'utf8')]),
);

// 1. Settings, by ID, in the page that installs the section.
let count = 0;
for (const name of sectionNames(path.join(ROOT, 'pack'))) {
  const command = `install-section ${name.replace('sp-', '')} path`;
  const page = [...pages.values()].find((html) => html.includes(command));
  if (!page) {
    problems.push(`${name} has no page`);
    continue;
  }
  const schema = sectionSchema(name);
  for (const { id } of [...schema.settings, ...schema.blocks.flatMap((b) => b.settings)]) {
    count++;
    if (!page.includes(`<code>${id}</code>`)) problems.push(`${name}: setting "${id}" is missing`);
  }
}

// 2. Links and files.
let links = 0;
for (const [file, html] of pages) {
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  for (const [, value] of html.matchAll(/\s(?:href|src|poster)="([^"]+)"/g)) {
    if (/^(https?:|mailto:|data:)/.test(value)) continue;
    links++;
    const where = `${path.relative(dist, file)}: ${value}`;
    if (value.startsWith('#')) {
      if (!ids.has(value.slice(1))) problems.push(`${where} points at nothing`);
      continue;
    }
    if (!value.startsWith(`${base}/`)) {
      problems.push(`${where} ignores the base path`);
      continue;
    }
    const target = path.join(dist, value.slice(base.length).split(/[?#]/)[0]);
    const found =
      existsSync(target) &&
      (statSync(target).isFile() || existsSync(path.join(target, 'index.html')));
    if (!found) problems.push(`${where} doesn't exist`);
  }
  const scripts = html.match(/<script\b/g)?.length ?? 0;
  if (/<script\b(?![^>]*\ssrc=)|<style\b|<[^>]*\s(?:style|on[a-z]+)=/.test(html))
    problems.push(`${path.relative(dist, file)} has inline code, which the site's policy blocks`);
  if (scripts > 1) problems.push(`${path.relative(dist, file)} has ${scripts} scripts`);
}

// 3. Recordings: WebM, MP4 and poster for every section, both files offered in its page (WebM
// first, the MP4 is the fallback), and no poster used twice.
const loops = path.join(dist, 'media/loops');
const media = existsSync(loops) ? readdirSync(loops) : [];
const recordings = new Set([
  ...sectionNames(path.join(ROOT, 'pack')),
  ...media.map((file) => path.parse(file).name),
]);
/** @type {Map<string, string>} */
const posters = new Map();
for (const name of recordings) {
  for (const type of ['webm', 'mp4', 'jpg'])
    if (!media.includes(`${name}.${type}`)) problems.push(`media/loops/${name}.${type} is missing`);
  const url = `${base}/media/loops/${name}`;
  const tags = [...pages.values()].flatMap((html) => html.match(/<video\b.*?<\/video>/gs) ?? []);
  const tag = tags.find((video) => video.includes(`poster="${url}.jpg"`));
  const sources = [...(tag ?? '').matchAll(/<source[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]);
  if (sources.join() !== `${url}.webm,${url}.mp4`)
    problems.push(`${name}: no page offers its WebM first and its MP4 second`);
  if (!media.includes(`${name}.jpg`)) continue;
  const hash = createHash('sha256')
    .update(readFileSync(path.join(loops, `${name}.jpg`)))
    .digest('hex');
  const twin = posters.get(hash);
  if (twin) problems.push(`${name}.jpg and ${twin}.jpg are the same picture`);
  posters.set(hash, name);
}

// 4. The passwords. Compared, never printed. The shown one is read before .env is loaded: the build
// doesn't read that file either.
const shown = process.env.PUBLIC_DEMO_STORE_PASSWORD;
loadEnv();
problems.push(
  ...passwordProblems(
    files
      .filter((file) => /\.(html|css|js|json|txt|xml|svg)$/.test(file))
      .map((file) => ({
        name: path.relative(dist, file).replaceAll(path.sep, '/'),
        text: readFileSync(file, 'utf8'),
      })),
    { store: process.env.SHOPIFY_STOREFRONT_PASSWORD, shown },
  ),
);

console.log(
  `${pages.size} pages, ${count} settings, ${links} internal links and files, ${recordings.size} recordings checked.`,
);
if (problems.length) {
  console.error(problems.map((p) => `  ${p}`).join('\n'));
  process.exit(1);
}
console.log('Docs are complete.');
