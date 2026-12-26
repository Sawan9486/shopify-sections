// The scripts write only into themes that no visitor sees. This asks the store before each start or
// push, because a theme that was a draft yesterday may be the live one today.
import { spawnSync } from 'node:child_process';
import { ROOT, STORE, cliEnv } from './env.mjs';

/** @typedef {{ id: string | number, name: string, role: string }} StoreTheme */

/**
 * Why this theme must not be written to, or null when it may. Anything but a clear yes is a no.
 * @param {StoreTheme[]} themes
 * @param {string} id
 * @returns {string | null}
 */
export function themeProblem(themes, id) {
  const theme = themes.find((t) => String(t.id) === id);
  if (!theme) return `Theme ${id} is not on ${STORE}.`;
  if (theme.role === 'live')
    return `Theme ${id} ("${theme.name}") is the LIVE theme. Use an unpublished copy of it.`;
  if (theme.role !== 'unpublished' && theme.role !== 'development')
    return `Theme ${id} ("${theme.name}") has the role "${theme.role}", not "unpublished".`;
  return null;
}

/** @returns {StoreTheme[]} */
function listThemes() {
  const args = ['exec', 'shopify', 'theme', 'list', '--store', STORE, '--json', '--no-color'];
  const run = spawnSync('pnpm', args, {
    cwd: ROOT,
    // CI: no questions, and the CLI doesn't try to update itself.
    env: cliEnv({ CI: '1' }),
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  try {
    if (run.status !== 0) throw new Error('theme list failed');
    const data = JSON.parse(run.stdout.slice(run.stdout.search(/[[{]/)));
    const themes = Array.isArray(data) ? data : data.themes;
    if (!Array.isArray(themes)) throw new Error('not a list');
    return themes;
  } catch {
    console.error(`Can't read the theme list of ${STORE}, so nothing is written to any theme.`);
    console.error('Is the Shopify CLI logged in? Try `pnpm exec shopify theme list`.');
    process.exit(1);
  }
}

/** Ends the script unless the theme may be written to. @param {string} id */
export function refuseLiveTheme(id) {
  const problem = themeProblem(listThemes(), id);
  if (!problem) return;
  console.error(`${problem}\nNothing was started or pushed.`);
  process.exit(1);
}
