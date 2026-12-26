#!/usr/bin/env node
// pnpm install-section <name> <theme-dir> [--dry-run]
// Copies one pack section into any theme folder: the section, its snippets and assets, and the
// locale keys it needs. Keys the theme already has are never changed. A dry run only prints.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './lib/env.mjs';
import { localeParts, sectionNames, sectionParts } from './lib/section-files.mjs';
import { mergeMissing, splitHeader } from './sync.mjs';

/**
 * @param {string} name "faq" or "sp-faq"
 * @param {string} themeDir
 * @param {{ dryRun?: boolean, packDir?: string }} [options]
 * @returns {string[]} one line per file: "+ new", "~ changed", "= same"
 */
export function installSection(name, themeDir, options = {}) {
  const { dryRun = false, packDir = path.join(ROOT, 'pack') } = options;
  const section = name.startsWith('sp-') ? name : `sp-${name}`;
  const known = sectionNames(packDir);
  if (!known.includes(section)) {
    throw new Error(`No section called "${name}". Choose one of: ${known.join(', ')}`);
  }
  for (const dir of ['layout', 'sections', 'locales']) {
    if (!existsSync(path.join(themeDir, dir))) {
      throw new Error(`${themeDir} doesn't look like a theme: it has no ${dir}/ folder.`);
    }
  }
  const parts = sectionParts(packDir, section);
  /** @type {string[]} */
  const report = [];
  // Everything is worked out first and written at the end, so an error leaves the theme as it was.
  /** @type {[string, Buffer][]} */
  const writes = [];
  /** @param {string} file @param {string | Buffer} content */
  const put = (file, content) => {
    const target = path.join(themeDir, file);
    const next = Buffer.from(content);
    const exists = existsSync(target);
    const same = exists && readFileSync(target).equals(next);
    report.push(`${same ? '=' : exists ? '~' : '+'} ${file}`);
    if (!same) writes.push([target, next]);
  };
  for (const file of parts.files) put(file, readFileSync(path.join(packDir, file)));
  for (const [file, wanted] of Object.entries(localeParts(packDir, parts))) {
    const target = path.join(themeDir, 'locales', file);
    const text = existsSync(target) ? readFileSync(target, 'utf8') : '{}';
    const { header, body } = splitHeader(text);
    /** @type {Record<string, unknown>} */
    let before;
    try {
      before = JSON.parse(body);
    } catch {
      throw new Error(`locales/${file} in the theme isn't valid JSON. Nothing was changed.`);
    }
    const after = mergeMissing(before, wanted);
    // Compare data, not text, so a file that needs nothing keeps its formatting.
    const same = JSON.stringify(before) === JSON.stringify(after);
    put(`locales/${file}`, same ? text : `${header}${JSON.stringify(after, null, 2)}\n`);
  }
  if (dryRun) return report;
  for (const [target, content] of writes) {
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
  return report;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const [name, dir] = args.filter((arg) => !arg.startsWith('--'));
  if (!name || !dir) {
    console.error('Usage: pnpm install-section <name> <theme-dir> [--dry-run]');
    console.error(`Sections: ${sectionNames(path.join(ROOT, 'pack')).join(', ')}`);
    process.exit(1);
  }
  try {
    const lines = installSection(name, path.resolve(dir), { dryRun });
    console.log(`${dryRun ? 'Would change' : 'Installed into'} ${path.resolve(dir)}`);
    console.log(lines.map((line) => `  ${line}`).join('\n'));
    console.log('  (+ new, ~ changed, = already the same)');
    if (dryRun) console.log('Dry run: nothing was written.');
    else console.log('Next: add the section in the theme editor.');
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
