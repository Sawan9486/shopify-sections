#!/usr/bin/env node
// Copy pack/* into a theme folder. pack/ is the source of truth.
//
//   pnpm sync <witherod|dawn> [--watch]
//   node scripts/sync.mjs --dest <dir> [--pack <dir>] [--watch]   (tests, any folder)
//
// Rules
// - sections/, snippets/, assets/, blocks/: every pack file is copied when its bytes differ.
//   Theme files named sp-* that no longer exist in pack/ are deleted. Nothing else is touched.
// - locales/*.json: merged, never replaced. Keys the pack owns (`section_pack` in storefront
//   files, `sections.sp_*` in schema files) follow the pack exactly; every other key the pack
//   has is added only if the theme is missing it. Theme keys are never overwritten.
// - Test pages (tests/fixtures: templates/ for both themes, <theme>/ for one) are copied to
//   templates/{page,product}.sp-*.json by the dev servers or with --with-tests. A plain sync, the one that
//   runs before a deploy, removes them.
// - Files are written only when their content changes, so `shopify theme dev` uploads only
//   what really changed.
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  watch,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, THEMES, isTheme } from './lib/env.mjs';

export const COPY_DIRS = ['sections', 'snippets', 'assets', 'blocks'];
const PREFIX = 'sp-';

/**
 * @typedef {{ copied: string[], deleted: string[], merged: string[] }} SyncReport
 */

/**
 * Split an optional leading block comment (Shopify locale files often start with one).
 * @param {string} text
 * @returns {{ header: string, body: string }}
 */
export function splitHeader(text) {
  const m = /^\s*\/\*[\s\S]*?\*\/\s*/.exec(text);
  return m ? { header: m[0], body: text.slice(m[0].length) } : { header: '', body: text };
}

/**
 * @param {unknown} v
 * @returns {v is Record<string, unknown>}
 */
function isObject(v) {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Add keys from `source` that `target` lacks, recursively. Existing target values win.
 * @param {Record<string, unknown>} target
 * @param {Record<string, unknown>} source
 * @returns {Record<string, unknown>}
 */
export function mergeMissing(target, source) {
  /** @type {Record<string, unknown>} */
  const out = { ...target };
  for (const [key, value] of Object.entries(source)) {
    const current = out[key];
    if (current === undefined) out[key] = value;
    else if (isObject(current) && isObject(value)) out[key] = mergeMissing(current, value);
  }
  return out;
}

/**
 * Is this key path owned by the pack (so the pack's value always wins)?
 * @param {string[]} keyPath
 */
export function isPackOwned(keyPath) {
  if (keyPath[0] === 'section_pack') return true;
  return keyPath[0] === 'sections' && keyPath.length >= 2 && keyPath[1].startsWith('sp_');
}

/**
 * Merge pack locale data into theme locale data.
 * Pack-owned subtrees are replaced by the pack's version (and removed when the pack drops
 * them); everything else is added only where missing.
 * @param {Record<string, unknown>} theme
 * @param {Record<string, unknown>} pack
 * @returns {Record<string, unknown>}
 */
export function mergeLocale(theme, pack) {
  /** @type {Record<string, unknown>} */
  const out = { ...theme };
  // Drop pack-owned keys the pack no longer has.
  if (!('section_pack' in pack)) delete out.section_pack;
  const themeSections = out.sections;
  const packSections = isObject(pack.sections) ? pack.sections : {};
  if (isObject(themeSections)) {
    /** @type {Record<string, unknown>} */
    const kept = {};
    for (const [k, v] of Object.entries(themeSections)) {
      if (!isPackOwned(['sections', k]) || k in packSections) kept[k] = v;
    }
    out.sections = kept;
  }
  for (const [key, value] of Object.entries(pack)) {
    if (isPackOwned([key])) {
      out[key] = value;
    } else if (key === 'sections' && isObject(value)) {
      /** @type {Record<string, unknown>} */
      const sections = isObject(out.sections) ? { ...out.sections } : {};
      for (const [k, v] of Object.entries(value)) {
        if (isPackOwned(['sections', k])) sections[k] = v;
        else if (sections[k] === undefined) sections[k] = v;
        else if (isObject(sections[k]) && isObject(v)) {
          sections[k] = mergeMissing(/** @type {Record<string, unknown>} */ (sections[k]), v);
        }
      }
      out.sections = sections;
    } else if (out[key] === undefined) {
      out[key] = value;
    } else if (isObject(out[key]) && isObject(value)) {
      out[key] = mergeMissing(/** @type {Record<string, unknown>} */ (out[key]), value);
    }
  }
  return out;
}

/**
 * @param {string} file
 * @param {string | Buffer} content
 * @returns {boolean} true when the file was written
 */
function writeIfChanged(file, content) {
  const next = typeof content === 'string' ? Buffer.from(content) : content;
  if (existsSync(file) && readFileSync(file).equals(next)) return false;
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, next);
  return true;
}

/**
 * @param {string} dir
 * @returns {string[]}
 */
function listFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isFile() && !d.name.startsWith('.'))
    .map((d) => d.name);
}

/**
 * Sync a pack folder into a theme folder once.
 * @param {string} packDir
 * @param {string} themeDir
 * @returns {SyncReport}
 */
export function syncOnce(packDir, themeDir) {
  /** @type {SyncReport} */
  const report = { copied: [], deleted: [], merged: [] };
  if (!existsSync(themeDir)) throw new Error(`Theme folder not found: ${themeDir}`);

  for (const dir of COPY_DIRS) {
    const from = path.join(packDir, dir);
    const to = path.join(themeDir, dir);
    const packFiles = listFiles(from);
    for (const name of packFiles) {
      if (writeIfChanged(path.join(to, name), readFileSync(path.join(from, name)))) {
        report.copied.push(`${dir}/${name}`);
      }
    }
    for (const name of listFiles(to)) {
      if (name.startsWith(PREFIX) && !packFiles.includes(name)) {
        rmSync(path.join(to, name));
        report.deleted.push(`${dir}/${name}`);
      }
    }
  }

  const localeFrom = path.join(packDir, 'locales');
  for (const name of listFiles(localeFrom).filter((n) => n.endsWith('.json'))) {
    const packData = JSON.parse(
      splitHeader(readFileSync(path.join(localeFrom, name), 'utf8')).body,
    );
    const target = path.join(themeDir, 'locales', name);
    let header = '';
    /** @type {Record<string, unknown>} */
    let themeData = {};
    if (existsSync(target)) {
      const parts = splitHeader(readFileSync(target, 'utf8'));
      header = parts.header;
      themeData = JSON.parse(parts.body);
    }
    const merged = mergeLocale(themeData, packData);
    // Compare data, not text: a file already merged (and maybe reformatted by Prettier)
    // is left exactly as it is.
    if (existsSync(target) && JSON.stringify(merged) === JSON.stringify(themeData)) continue;
    if (writeIfChanged(target, header + JSON.stringify(merged, null, 2) + '\n')) {
      report.merged.push(`locales/${name}`);
    }
  }
  return report;
}

/**
 * Copy the test page templates into a theme, or remove them.
 * @param {string} themeDir
 * @param {string | null} name theme name, or null to remove them
 */
export function syncTestPages(themeDir, name) {
  const to = path.join(themeDir, 'templates');
  const from = name
    ? ['templates', name].map((dir) => path.join(ROOT, 'tests', 'fixtures', dir))
    : [];
  /** @type {Map<string, string>} */
  const pages = new Map(from.flatMap((dir) => listFiles(dir).map((f) => [f, path.join(dir, f)])));
  for (const [file, source] of pages) writeIfChanged(path.join(to, file), readFileSync(source));
  for (const file of listFiles(to)) {
    if (/^(page|product)\.sp-/.test(file) && !pages.has(file)) rmSync(path.join(to, file));
  }
}

/**
 * @param {SyncReport} r
 * @param {string} label
 */
function log(r, label) {
  const parts = [
    ...r.copied.map((f) => `+ ${f}`),
    ...r.deleted.map((f) => `- ${f}`),
    ...r.merged.map((f) => `~ ${f}`),
  ];
  const time = new Date().toTimeString().slice(0, 8);
  console.log(
    parts.length
      ? `[sync ${label} ${time}]\n  ${parts.join('\n  ')}`
      : `[sync ${label} ${time}] up to date`,
  );
}

/**
 * Sync now, then again on every change under packDir. Returns a function that stops watching.
 * @param {string} packDir
 * @param {string} themeDir
 * @param {string} label
 * @returns {() => void}
 */
export function watchSync(packDir, themeDir, label) {
  log(syncOnce(packDir, themeDir), label);
  /** @type {NodeJS.Timeout | undefined} */
  let timer;
  const watcher = watch(packDir, { recursive: true }, () => {
    clearTimeout(timer);
    // Editors save in bursts (temp file, rename); wait a moment, then sync everything.
    timer = setTimeout(() => {
      try {
        const r = syncOnce(packDir, themeDir);
        if (r.copied.length || r.deleted.length || r.merged.length) log(r, label);
      } catch (err) {
        console.error(`[sync ${label}] ${err instanceof Error ? err.message : err}`);
      }
    }, 60);
  });
  console.log(`[sync ${label}] watching ${path.relative(ROOT, packDir) || packDir}`);
  return () => {
    clearTimeout(timer);
    watcher.close();
  };
}

/**
 * @param {string[]} argv
 */
function main(argv) {
  /** @param {string} flag */
  const valueOf = (flag) => {
    const i = argv.indexOf(flag);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const watchMode = argv.includes('--watch');
  const packDir = path.resolve(valueOf('--pack') ?? path.join(ROOT, 'pack'));
  const destArg = valueOf('--dest');
  const name = argv.find(
    (a, i) => !a.startsWith('--') && !['--pack', '--dest'].includes(argv[i - 1]),
  );

  let themeDir;
  let label;
  if (destArg) {
    themeDir = path.resolve(destArg);
    label = path.basename(themeDir);
  } else if (name && isTheme(name)) {
    themeDir = path.join(ROOT, 'themes', name);
    label = name;
    if (!existsSync(themeDir)) {
      console.error(
        name === 'dawn'
          ? 'themes/dawn is missing. Run `pnpm themes:fetch` first.'
          : `themes/${name} is missing.`,
      );
      process.exit(1);
    }
  } else {
    console.error(`Usage: pnpm sync <${THEMES.join('|')}> [--watch]`);
    process.exit(1);
  }

  if (!destArg) syncTestPages(themeDir, argv.includes('--with-tests') ? label : null);

  if (watchMode) {
    const stop = watchSync(packDir, themeDir, label);
    const quit = () => {
      stop();
      process.exit(0);
    };
    process.on('SIGINT', quit);
    process.on('SIGTERM', quit);
  } else {
    log(syncOnce(packDir, themeDir), label);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2));
}
