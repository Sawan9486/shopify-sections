// Shared helpers for repo scripts. Node built-ins only.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// The docs build bundles these helpers into another folder, so it names the repo folder itself.
export const ROOT =
  process.env.SECTION_PACK_ROOT ||
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** The only store this project may contact. */
export const STORE = 'witherod-kiln-demo.myshopify.com';

/** Dawn release fetched by `pnpm themes:fetch` (latest tag, confirmed 17 Dec 2026). */
export const DEFAULT_DAWN_REF = 'v16.2.0';

/** Themes that `pnpm sync` and `pnpm dev:*` know about. */
export const THEMES = /** @type {const} */ (['witherod', 'dawn']);

/**
 * Load `.env` into process.env if it exists. Values are never printed.
 * Variables already set in the environment win.
 */
export function loadEnv() {
  const file = path.join(ROOT, '.env');
  if (existsSync(file)) process.loadEnvFile(file);
}

/**
 * Environment for any Shopify CLI child process: analytics off, store pinned.
 * @param {Record<string, string>} [extra]
 * @returns {NodeJS.ProcessEnv}
 */
export function cliEnv(extra = {}) {
  /** @type {NodeJS.ProcessEnv} */
  const env = {
    ...process.env,
    SHOPIFY_CLI_NO_ANALYTICS: '1',
    SHOPIFY_FLAG_STORE: STORE,
    ...extra,
  };
  // `theme` commands read SHOPIFY_CLI_THEME_TOKEN as --password. .env.example leaves it
  // empty, and an empty token would replace the normal login, so drop it when blank.
  if (!env.SHOPIFY_CLI_THEME_TOKEN?.trim()) delete env.SHOPIFY_CLI_THEME_TOKEN;
  return env;
}

/**
 * @param {string} name
 * @returns {name is (typeof THEMES)[number]}
 */
export function isTheme(name) {
  return /** @type {readonly string[]} */ (THEMES).includes(name);
}
