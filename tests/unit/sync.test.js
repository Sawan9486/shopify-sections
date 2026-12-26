// @vitest-environment node
import { mkdtempSync, mkdirSync, readFileSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mergeLocale, splitHeader, syncOnce } from '../../scripts/sync.mjs';

/** @type {string} */
let base;
/** @type {string} */
let pack;
/** @type {string} */
let theme;

/**
 * @param {string} file
 * @param {string} text
 */
function put(file, text) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
}

beforeEach(() => {
  base = mkdtempSync(path.join(tmpdir(), 'sp-sync-'));
  pack = path.join(base, 'pack');
  theme = path.join(base, 'theme');
  put(path.join(pack, 'sections', 'sp-test.liquid'), '<p>one</p>\n');
  put(path.join(pack, 'assets', 'sp-test.js'), 'export {};\n');
  put(
    path.join(pack, 'locales', 'en.default.json'),
    JSON.stringify({
      section_pack: { general: { close: 'Close' } },
      general: { new_key: 'From pack' },
    }),
  );
  put(
    path.join(pack, 'locales', 'en.default.schema.json'),
    JSON.stringify({ sections: { sp_test: { name: 'Test' } } }),
  );
  put(path.join(theme, 'sections', 'header.liquid'), 'theme header\n');
  put(path.join(theme, 'assets', 'base.css'), 'body{}\n');
  put(
    path.join(theme, 'locales', 'en.default.json'),
    '/* Theme comment */\n' +
      JSON.stringify({ general: { close: 'Shut', new_key: 'Theme value' } }, null, 2),
  );
});

afterEach(() => rmSync(base, { recursive: true, force: true }));

describe('syncOnce', () => {
  it('copies pack files and leaves theme files alone', () => {
    const r = syncOnce(pack, theme);
    expect(r.copied.sort()).toEqual(['assets/sp-test.js', 'sections/sp-test.liquid']);
    expect(readFileSync(path.join(theme, 'sections', 'sp-test.liquid'), 'utf8')).toBe(
      '<p>one</p>\n',
    );
    expect(readFileSync(path.join(theme, 'sections', 'header.liquid'), 'utf8')).toBe(
      'theme header\n',
    );
  });

  it('writes nothing on a second run', () => {
    syncOnce(pack, theme);
    expect(syncOnce(pack, theme)).toEqual({ copied: [], deleted: [], merged: [] });
  });

  it('copies an edit and deletes sp-* files removed from the pack', () => {
    syncOnce(pack, theme);
    put(path.join(pack, 'sections', 'sp-test.liquid'), '<p>two</p>\n');
    expect(syncOnce(pack, theme).copied).toEqual(['sections/sp-test.liquid']);
    expect(readFileSync(path.join(theme, 'sections', 'sp-test.liquid'), 'utf8')).toBe(
      '<p>two</p>\n',
    );

    rmSync(path.join(pack, 'sections', 'sp-test.liquid'));
    expect(syncOnce(pack, theme).deleted).toEqual(['sections/sp-test.liquid']);
    expect(existsSync(path.join(theme, 'sections', 'sp-test.liquid'))).toBe(false);
    expect(existsSync(path.join(theme, 'sections', 'header.liquid'))).toBe(true);
  });

  it('merges locales: adds missing keys, keeps theme values and the header comment', () => {
    syncOnce(pack, theme);
    const text = readFileSync(path.join(theme, 'locales', 'en.default.json'), 'utf8');
    expect(text.startsWith('/* Theme comment */')).toBe(true);
    const data = JSON.parse(splitHeader(text).body);
    expect(data.general).toEqual({ close: 'Shut', new_key: 'Theme value' });
    expect(data.section_pack.general.close).toBe('Close');
    const schema = JSON.parse(
      readFileSync(path.join(theme, 'locales', 'en.default.schema.json'), 'utf8'),
    );
    expect(schema.sections.sp_test.name).toBe('Test');
  });

  it('fails clearly when the theme folder is missing', () => {
    expect(() => syncOnce(pack, path.join(base, 'nope'))).toThrow(/Theme folder not found/);
  });
});

describe('mergeLocale', () => {
  it('lets the pack update and remove the keys it owns', () => {
    const theme1 = {
      section_pack: { general: { close: 'Old' } },
      sections: { header: { name: 'Header' }, sp_old: { name: 'Old' }, sp_faq: { name: 'FAQ v1' } },
    };
    const merged = mergeLocale(theme1, {
      section_pack: { general: { close: 'Close' } },
      sections: { sp_faq: { name: 'FAQ' }, header: { name: 'Pack header' } },
    });
    expect(merged.section_pack).toEqual({ general: { close: 'Close' } });
    expect(merged.sections).toEqual({ header: { name: 'Header' }, sp_faq: { name: 'FAQ' } });
  });
});

describe('watch mode', () => {
  it('copies a change and a delete within 3 seconds', async () => {
    const script = path.resolve('scripts/sync.mjs');
    const child = spawn(process.execPath, [script, '--pack', pack, '--dest', theme, '--watch'], {
      stdio: 'pipe',
    });
    // Start-up is not what is timed: wait until the watcher says it is ready (Node sets up
    // recursive fs.watch on Linux asynchronously), then let it settle. Under load the
    // first edit could otherwise land before the watcher exists and be missed.
    let out = '';
    child.stdout.on('data', (chunk) => (out += chunk));
    try {
      const target = path.join(theme, 'sections', 'sp-test.liquid');
      await waitFor(() => existsSync(target) && out.includes('watching'), 15000);
      await new Promise((r) => setTimeout(r, 300));
      put(path.join(pack, 'sections', 'sp-test.liquid'), '<p>watched</p>\n');
      let t0 = Date.now();
      await waitFor(() => readFileSync(target, 'utf8') === '<p>watched</p>\n');
      expect(Date.now() - t0).toBeLessThan(3000);
      rmSync(path.join(pack, 'sections', 'sp-test.liquid'));
      t0 = Date.now();
      await waitFor(() => !existsSync(target));
      expect(Date.now() - t0).toBeLessThan(3000);
    } finally {
      child.kill('SIGTERM');
    }
  });
});

/**
 * @param {() => boolean} test
 * @param {number} [timeout]
 */
async function waitFor(test, timeout = 3000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (test()) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error('Timed out');
}

describe('locale formatting', () => {
  it('leaves an already merged locale file untouched, whatever its formatting', () => {
    syncOnce(pack, theme);
    const file = path.join(theme, 'locales', 'en.default.json');
    const data = JSON.parse(splitHeader(readFileSync(file, 'utf8')).body);
    const compact = '/* Theme comment */\n' + JSON.stringify(data) + '\n';
    writeFileSync(file, compact);
    expect(syncOnce(pack, theme).merged).toEqual([]);
    expect(readFileSync(file, 'utf8')).toBe(compact);
  });
});
