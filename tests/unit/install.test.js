// @vitest-environment node
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { installSection } from '../../scripts/install-section.mjs';
import { sectionNames, sectionParts } from '../../scripts/lib/section-files.mjs';
import { zip } from '../../scripts/lib/zip.mjs';
import { packageFiles } from '../../scripts/package.mjs';

/** @type {string} */
let theme;
const HEADER = '/* a comment that Shopify puts here */\n';

beforeEach(() => {
  theme = mkdtempSync(path.join(tmpdir(), 'sp-theme-'));
  for (const dir of ['layout', 'sections', 'snippets', 'assets', 'locales'])
    mkdirSync(path.join(theme, dir));
  writeFileSync(
    path.join(theme, 'locales/en.default.json'),
    `${HEADER}{"general":{"close":"Shut"},"section_pack":{"faq":{"expand_all":"Open everything"}}}`,
  );
  writeFileSync(path.join(theme, 'locales/en.default.schema.json'), '{"names":{"a":"A"}}');
});
afterEach(() => rmSync(theme, { recursive: true, force: true }));

/** @param {string} dir @returns {Record<string, string>} */
const snapshot = (dir) =>
  Object.fromEntries(
    readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile())
      .map((f) => path.join(f.parentPath, f.name))
      .map((f) => [f, readFileSync(f, 'utf8')]),
  );

describe('install-section', () => {
  it('finds everything a section needs', () => {
    expect(sectionNames('pack')).toHaveLength(6);
    expect(sectionParts('pack', 'sp-trust-badges').files).toEqual([
      'assets/sp-trust-badges.css',
      'sections/sp-trust-badges.liquid',
      'snippets/sp-icon.liquid',
    ]);
    const faq = sectionParts('pack', 'sp-faq');
    expect(faq.files).toContain('snippets/sp-faq-jsonld.liquid');
    expect(faq.labels).toEqual(['sp_all', 'sp_faq']);
  });

  it('copies the files, adds missing keys, and leaves the theme’s own alone', () => {
    installSection('faq', theme);
    expect(existsSync(path.join(theme, 'assets/sp-faq.js'))).toBe(true);
    const text = readFileSync(path.join(theme, 'locales/en.default.json'), 'utf8');
    expect(text.startsWith(HEADER)).toBe(true);
    const strings = JSON.parse(text.slice(HEADER.length));
    expect(strings.general.close).toBe('Shut');
    expect(strings.section_pack.faq.expand_all, 'the merchant’s wording stays').toBe(
      'Open everything',
    );
    expect(strings.section_pack.faq.collapse_all).toBe('Collapse all');
    const labels = JSON.parse(
      readFileSync(path.join(theme, 'locales/en.default.schema.json'), 'utf8'),
    );
    expect(Object.keys(labels)).toEqual(['names', 'sections']);
    expect(Object.keys(labels.sections)).toEqual(['sp_all', 'sp_faq']);
    // A second run finds nothing to do.
    expect(installSection('sp-faq', theme).every((line) => line.startsWith('='))).toBe(true);
  });

  it('every text key a section uses comes with it', () => {
    for (const name of sectionNames('pack')) installSection(name, theme);
    const read = (/** @type {string} */ f) =>
      JSON.parse(readFileSync(path.join(theme, 'locales', f), 'utf8').replace(HEADER, ''));
    const strings = read('en.default.json');
    const labels = read('en.default.schema.json');
    /** @param {any} from @param {string} key */
    const at = (from, key) => key.split('.').reduce((o, k) => o?.[k], from);
    const missing = [];
    for (const [file, text] of Object.entries(snapshot(theme))) {
      if (!file.endsWith('.liquid')) continue;
      for (const [, key] of text.matchAll(/'(section_pack\.[\w.]+)' \| t/g))
        if (typeof at(strings, key) !== 'string') missing.push(key);
      for (const [, key] of text.matchAll(/"t:(sections\.[\w.]+)"/g))
        if (typeof at(labels, key) !== 'string') missing.push(key);
    }
    expect(missing).toEqual([]);
  });

  it('a dry run changes nothing', () => {
    const before = snapshot(theme);
    const lines = installSection('size-guide', theme, { dryRun: true });
    expect(lines).toContain('+ sections/sp-size-guide.liquid');
    expect(lines).toContain('~ locales/en.default.json');
    expect(snapshot(theme)).toEqual(before);
  });

  it('stops before writing anything when a locale file is broken', () => {
    writeFileSync(path.join(theme, 'locales/en.default.schema.json'), '{ broken');
    const before = snapshot(theme);
    expect(() => installSection('faq', theme)).toThrow(/isn't valid JSON/);
    expect(snapshot(theme)).toEqual(before);
  });

  it('refuses unknown sections and folders that are not themes', () => {
    expect(() => installSection('carousel', theme)).toThrow(/No section called/);
    expect(() => installSection('faq', path.join(theme, 'assets'))).toThrow(/look like a theme/);
  });
});

describe('package', () => {
  it('zips open with the system unzip and give back the same files', () => {
    const files = packageFiles('pack', ['sp-faq']);
    const file = path.join(theme, 'faq.zip');
    writeFileSync(file, zip(files));
    const out = path.join(theme, 'out');
    // python3's zipfile checks the checksums; it is on the CI image too.
    execFileSync('python3', ['-I', '-m', 'zipfile', '-e', file, out]);
    for (const { name, data } of files) expect(readFileSync(path.join(out, name))).toEqual(data);
    expect(files.map((f) => f.name)).toContain('locales-to-merge/en.default.json');
  });
});
