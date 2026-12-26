// What one pack section is made of: found by reading its Liquid, never by a hand-kept list.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

/** @param {string} packDir @returns {string[]} section names, "sp-faq" */
export function sectionNames(packDir) {
  return readdirSync(path.join(packDir, 'sections'))
    .filter((f) => /^sp-.*\.liquid$/.test(f))
    .map((f) => f.replace(/\.liquid$/, ''))
    .sort();
}

/**
 * Files (relative to the pack) and locale groups a section needs.
 * @param {string} packDir
 * @param {string} name "sp-faq"
 * @returns {{ files: string[], strings: string[], labels: string[] }}
 */
export function sectionParts(packDir, name) {
  const files = new Set();
  const strings = new Set();
  const labels = new Set();
  /** @param {string} file */
  const read = (file) => {
    if (files.has(file)) return;
    const full = path.join(packDir, file);
    if (!existsSync(full)) throw new Error(`${name} needs ${file}, which is not in the pack`);
    files.add(file);
    const text = readFileSync(full, 'utf8');
    for (const [, snippet] of text.matchAll(/render '(sp-[\w-]+)'/g))
      read(`snippets/${snippet}.liquid`);
    for (const [, asset] of text.matchAll(/'(sp-[\w-]+\.(?:css|js))' \| asset_url/g)) {
      files.add(`assets/${asset}`);
      if (!existsSync(path.join(packDir, 'assets', asset)))
        throw new Error(`${name} needs assets/${asset}, which is not in the pack`);
    }
    for (const [, group] of text.matchAll(/'section_pack\.(\w+)\./g)) strings.add(group);
    for (const [, group] of text.matchAll(/"t:sections\.(sp_\w+)\./g)) labels.add(group);
  };
  read(`sections/${name}.liquid`);
  return { files: [...files].sort(), strings: [...strings].sort(), labels: [...labels].sort() };
}

/**
 * The part of the pack's locale files that belongs to a section.
 * @param {string} packDir
 * @param {{ strings: string[], labels: string[] }} parts
 * @returns {Record<string, Record<string, unknown>>} by file name
 */
export function localeParts(packDir, { strings, labels }) {
  /** @param {string} file */
  const read = (file) => JSON.parse(readFileSync(path.join(packDir, 'locales', file), 'utf8'));
  /** @param {Record<string, unknown>} from @param {string[]} keys */
  const pick = (from, keys) => Object.fromEntries(keys.map((key) => [key, from[key]]));
  return {
    'en.default.json': { section_pack: pick(read('en.default.json').section_pack, strings) },
    'en.default.schema.json': { sections: pick(read('en.default.schema.json').sections, labels) },
  };
}
