#!/usr/bin/env node
// Fail if a hex colour appears outside the token file.
// Allowed: themes/witherod/assets/base.css (the tokens) and themes/witherod/config/*.json
// (colour settings must have hex defaults), and the favicon, a standalone file that the browser
// draws outside the page, so it cannot read the tokens (it uses --paper and --ink). Pack files carry no colours at all: they read
// the theme's variables with rgb() fallbacks (DESIGN.md section 1).
//
// Scanned: .css files whole; .liquid files inside {% style %}/<style> blocks and style="";
// .svg and .js files whole. Comments are stripped first.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './lib/env.mjs';

const ROOTS = ['pack', 'themes/witherod'];
const ALLOWED = [
  /^themes\/witherod\/assets\/base\.css$/,
  /^themes\/witherod\/config\/[^/]+\.json$/,
  /^themes\/witherod\/assets\/favicon\.svg$/,
];
const HEX = /(?<![\w&$-])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])/gi;

/**
 * @param {string} text
 * @param {string} ext
 * @returns {string[]} hex values found in colour contexts
 */
export function findHex(text, ext) {
  let scan = text;
  if (ext === '.css' || ext === '.js') scan = scan.replace(/\/\*[\s\S]*?\*\//g, '');
  if (ext === '.js') scan = scan.replace(/^\s*\/\/.*$/gm, '');
  if (ext === '.liquid') {
    scan = scan.replace(/\{%-?\s*comment\s*-?%\}[\s\S]*?\{%-?\s*endcomment\s*-?%\}/g, '');
    const parts = [
      ...scan.matchAll(
        /\{%-?\s*style(?:sheet)?\s*-?%\}([\s\S]*?)\{%-?\s*endstyle(?:sheet)?\s*-?%\}/g,
      ),
      ...scan.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi),
      ...scan.matchAll(/\sstyle\s*=\s*"([^"]*)"/gi),
      ...scan.matchAll(/\s(?:fill|stroke|stop-color|color)\s*=\s*"([^"]*)"/gi),
    ].map((m) => m[1]);
    scan = parts.join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  }
  return [...scan.matchAll(HEX)].map((m) => m[0]);
}

/**
 * @param {string} dir
 * @returns {string[]}
 */
function walk(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

function main() {
  const problems = [];
  for (const root of ROOTS) {
    for (const file of walk(path.join(ROOT, root))) {
      const rel = path.relative(ROOT, file).split(path.sep).join('/');
      const ext = path.extname(file);
      if (!['.css', '.liquid', '.svg', '.js'].includes(ext)) continue;
      if (ALLOWED.some((re) => re.test(rel))) continue;
      // Synced copies are checked at their source in pack/.
      if (/^themes\/[^/]+\/(sections|snippets|assets|blocks)\/sp-/.test(rel)) continue;
      const found = findHex(readFileSync(file, 'utf8'), ext);
      if (found.length) problems.push(`${rel}: ${[...new Set(found)].join(', ')}`);
    }
  }
  if (problems.length) {
    console.error('Hex colours outside the token file (use a token from base.css):');
    for (const p of problems) console.error(`  ${p}`);
    process.exit(1);
  }
  console.log('Hex check: no hex colours outside themes/witherod/assets/base.css and config/.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
