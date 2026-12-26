#!/usr/bin/env node
// pnpm dev:<witherod|dawn>: sync pack/ into the theme, keep syncing, and run
// `shopify theme dev` against that theme's own unpublished theme on the dev store.
//
// It refuses to start on the live theme, because it writes into the theme it previews.
// Each server needs its own theme ID: without --theme the CLI shares one development theme
// per store, so the two servers would overwrite each other.
// The storefront password goes through SHOPIFY_FLAG_STORE_PASSWORD, never argv, so it does not
// show in the process list.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { ROOT, STORE, cliEnv, isTheme, loadEnv } from './lib/env.mjs';
import { refuseLiveTheme } from './lib/theme-guard.mjs';
import { syncTestPages, watchSync } from './sync.mjs';

/** @type {Record<string, { port: number, idVar: string }>} */
const SERVERS = {
  witherod: { port: 9292, idVar: 'WITHEROD_THEME_ID' },
  dawn: { port: 9293, idVar: 'DAWN_THEME_ID' },
};

const name = process.argv[2] ?? '';
if (!isTheme(name)) {
  console.error('Usage: node scripts/dev.mjs <witherod|dawn>');
  process.exit(1);
}
const { port, idVar } = SERVERS[name];
loadEnv();

const themeDir = path.join(ROOT, 'themes', name);
if (!existsSync(themeDir)) {
  console.error(
    name === 'dawn'
      ? 'themes/dawn is missing. Run `pnpm themes:fetch` first.'
      : `themes/${name} is missing.`,
  );
  process.exit(1);
}

const themeId = process.env[idVar]?.trim();
if (!themeId || !/^\d+$/.test(themeId)) {
  console.error(
    `${idVar} is not set (or is not a numeric theme ID).\n` +
      `Each dev server previews its own unpublished theme on ${STORE}.\n` +
      `Push it once with:\n` +
      `  pnpm sync ${name} && pnpm exec shopify theme push --path themes/${name} --unpublished --store ${STORE}\n` +
      `then put the new theme ID in .env as ${idVar}=<id>.`,
  );
  process.exit(1);
}
if (process.env.SHOPIFY_STORE && process.env.SHOPIFY_STORE !== STORE) {
  console.error(`SHOPIFY_STORE must be ${STORE}. This project uses no other store.`);
  process.exit(1);
}
if (!process.env.SHOPIFY_STOREFRONT_PASSWORD) {
  console.error(
    'SHOPIFY_STOREFRONT_PASSWORD is not set in .env. The dev store is password-protected.',
  );
  process.exit(1);
}

refuseLiveTheme(themeId);
syncTestPages(themeDir, name);
const stopSync = watchSync(path.join(ROOT, 'pack'), themeDir, name);

const args = [
  'exec',
  'shopify',
  'theme',
  'dev',
  '--path',
  themeDir,
  '--store',
  STORE,
  '--theme',
  themeId,
  '--host',
  '127.0.0.1',
  '--port',
  String(port),
  '--no-color',
];
const env = cliEnv({ SHOPIFY_FLAG_STORE_PASSWORD: process.env.SHOPIFY_STOREFRONT_PASSWORD });
const child = spawn('pnpm', args, { cwd: ROOT, env, stdio: 'inherit' });
console.log(`[dev ${name}] shopify theme dev on http://127.0.0.1:${port} (pid ${child.pid})`);

/** @param {NodeJS.Signals} signal */
function stop(signal) {
  stopSync();
  if (child.exitCode === null) child.kill(signal);
}
process.on('SIGINT', () => stop('SIGINT'));
process.on('SIGTERM', () => stop('SIGTERM'));
child.on('exit', (code) => {
  stopSync();
  process.exit(code ?? 0);
});
