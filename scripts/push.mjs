#!/usr/bin/env node
// pnpm push:<witherod|dawn>: sync pack/ into the theme, without the test pages, and push it to that
// theme's own unpublished theme on the dev store. Refuses the live theme. Stop the dev server first:
// it puts the test pages back.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { ROOT, STORE, cliEnv, isTheme, loadEnv } from './lib/env.mjs';
import { refuseLiveTheme } from './lib/theme-guard.mjs';
import { syncOnce, syncTestPages } from './sync.mjs';

const name = process.argv[2] ?? '';
if (!isTheme(name) || process.argv.length > 3) {
  console.error('Usage: node scripts/push.mjs <witherod|dawn>');
  process.exit(1);
}
loadEnv();
const idVar = `${name.toUpperCase()}_THEME_ID`;
const id = process.env[idVar]?.trim() ?? '';
if (!/^\d+$/.test(id)) {
  console.error(`${idVar} is not set (or is not a numeric theme ID).`);
  process.exit(1);
}
const themeDir = path.join(ROOT, 'themes', name);
if (!existsSync(themeDir)) {
  console.error(`themes/${name} is missing.`);
  process.exit(1);
}

refuseLiveTheme(id);
syncTestPages(themeDir, null);
syncOnce(path.join(ROOT, 'pack'), themeDir);
// No --allow-live, so the CLI itself is a second guard.
const args = ['exec', 'shopify', 'theme', 'push', '--path', themeDir, '--store', STORE];
const run = spawnSync('pnpm', [...args, '--theme', id, '--no-color'], {
  cwd: ROOT,
  env: cliEnv({ CI: '1' }),
  stdio: ['ignore', 'inherit', 'inherit'],
});
process.exit(run.status ?? 1);
