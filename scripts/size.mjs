#!/usr/bin/env node
// pnpm size: gzip each pack/assets/sp-*.js as written (unminified) and fail over budget.
// Measuring the unminified file keeps the budget true whether or not Shopify's CDN minifies.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { ROOT } from './lib/env.mjs';

export const BUDGET = 5120;

/**
 * @param {string} dir
 * @returns {{ file: string, raw: number, gz: number }[]}
 */
export function measure(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => /^sp-.*\.js$/.test(f))
    .sort()
    .map((file) => {
      const buf = readFileSync(path.join(dir, file));
      // Default gzip level (6), a little larger than level 9, so the budget errs on the safe side.
      const gz = gzipSync(buf).length;
      return { file, raw: buf.length, gz };
    });
}

const rows = measure(path.join(ROOT, 'pack', 'assets'));
if (!rows.length) {
  console.log('No pack/assets/sp-*.js files yet. Nothing to measure.');
  process.exit(0);
}
const w = Math.max(...rows.map((r) => r.file.length), 4);
console.log(`${'File'.padEnd(w)}  ${'Raw B'.padStart(7)}  ${'Gzip B'.padStart(7)}  Budget`);
let over = 0;
for (const r of rows) {
  const ok = r.gz <= BUDGET;
  if (!ok) over++;
  console.log(
    `${r.file.padEnd(w)}  ${String(r.raw).padStart(7)}  ${String(r.gz).padStart(7)}  ${ok ? 'ok' : `OVER by ${r.gz - BUDGET} B`}`,
  );
}
console.log(`\nBudget: ${BUDGET} B gzipped per file.`);
if (over) {
  console.error(`${over} file(s) over budget.`);
  process.exit(1);
}
