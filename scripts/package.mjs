#!/usr/bin/env node
// pnpm package: one zip per section and one with the whole pack, in release/ (git-ignored).
// Each zip mirrors a theme folder and holds only what that section needs, with the licence.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './lib/env.mjs';
import { localeParts, sectionNames, sectionParts } from './lib/section-files.mjs';
import { zip } from './lib/zip.mjs';

/**
 * @param {string} packDir
 * @param {string[]} names
 * @returns {{ name: string, data: Buffer }[]}
 */
export function packageFiles(packDir, names) {
  const all = names.map((name) => sectionParts(packDir, name));
  const files = [...new Set(all.flatMap((parts) => parts.files))].sort();
  const locales = localeParts(packDir, {
    strings: [...new Set(all.flatMap((parts) => parts.strings))].sort(),
    labels: [...new Set(all.flatMap((parts) => parts.labels))].sort(),
  });
  return [
    { name: 'README.txt', data: Buffer.from(readme(names)) },
    { name: 'LICENSE.txt', data: readFileSync(path.join(ROOT, 'LICENSE')) },
    ...files.map((name) => ({ name, data: readFileSync(path.join(packDir, name)) })),
    ...Object.entries(locales).map(([name, data]) => ({
      name: `locales-to-merge/${name}`,
      data: Buffer.from(`${JSON.stringify(data, null, 2)}\n`),
    })),
  ];
}

/** @param {string[]} names */
function readme(names) {
  return `Shopify section pack: ${names.join(', ')}

1. Copy the files in sections/, snippets/ and assets/ into the same folders of your theme.
2. Open each file in locales-to-merge/ and add its keys to the file of the same name in your
   theme's locales/ folder. Don't replace the theme's file.
3. In the theme editor, choose "Add section" and pick the section by its name.

Try it on a copy of your theme first. Licence: MIT (LICENSE.txt). The icons are from Lucide
(lucide.dev), ISC licence.
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const packDir = path.join(ROOT, 'pack');
  const out = path.join(ROOT, 'release');
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out);
  const names = sectionNames(packDir);
  /** @type {[string, string[]][]} */
  const zips = names.map((name) => [name, [name]]);
  zips.push(['section-pack-all', names]);
  for (const [file, wanted] of zips) {
    const files = packageFiles(packDir, wanted);
    const data = zip(files);
    writeFileSync(path.join(out, `${file}.zip`), data);
    const kb = (data.length / 1024).toFixed(1);
    console.log(
      `${`${file}.zip`.padEnd(34)} ${String(files.length).padStart(3)} files ${kb.padStart(6)} KB`,
    );
  }
}
