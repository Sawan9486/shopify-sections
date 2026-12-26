#!/usr/bin/env node
// pnpm check: Theme Check on pack/ alone, then on each theme with the pack synced in.
// Any error fails the run (--fail-level error). Warnings are printed, not fatal.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { ROOT, cliEnv } from './lib/env.mjs';
import { syncOnce } from './sync.mjs';

const targets = [
  { label: 'pack', dir: path.join(ROOT, 'pack') },
  { label: 'witherod', dir: path.join(ROOT, 'themes', 'witherod'), sync: true },
  { label: 'dawn', dir: path.join(ROOT, 'themes', 'dawn'), sync: true },
];

let failed = false;
for (const t of targets) {
  if (!existsSync(t.dir)) {
    console.error(
      `\n✗ ${t.label}: ${path.relative(ROOT, t.dir)} is missing` +
        (t.label === 'dawn' ? ' (run `pnpm themes:fetch`)' : ''),
    );
    failed = true;
    continue;
  }
  if (t.sync) syncOnce(path.join(ROOT, 'pack'), t.dir);
  console.log(`\n== theme check: ${t.label}`);
  const r = spawnSync(
    'pnpm',
    ['exec', 'shopify', 'theme', 'check', '--path', t.dir, '--fail-level', 'error', '--no-color'],
    { cwd: ROOT, env: cliEnv(), stdio: 'inherit' },
  );
  if (r.status !== 0) {
    console.error(`✗ ${t.label}: theme check failed`);
    failed = true;
  }
}
process.exit(failed ? 1 : 0);
