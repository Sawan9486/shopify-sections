#!/usr/bin/env node
// Clone Dawn at DAWN_REF into themes/dawn (git-ignored). Needs git and network, no login.
// Usage: pnpm themes:fetch [--force]
import { execFileSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { DEFAULT_DAWN_REF, ROOT, loadEnv } from './lib/env.mjs';

loadEnv();
const ref = process.env.DAWN_REF || DEFAULT_DAWN_REF;
const dest = path.join(ROOT, 'themes', 'dawn');
const force = process.argv.includes('--force');

if (!/^[\w.\-/]+$/.test(ref)) {
  console.error(`DAWN_REF "${ref}" is not a valid git ref.`);
  process.exit(1);
}

if (existsSync(dest)) {
  if (!force) {
    console.log(`themes/dawn already exists. Run with --force to fetch ${ref} again.`);
    process.exit(0);
  }
  rmSync(dest, { recursive: true, force: true });
}

console.log(`Cloning Shopify/dawn at ${ref} into themes/dawn ...`);
execFileSync(
  'git',
  [
    '-c',
    'advice.detachedHead=false',
    'clone',
    '--depth',
    '1',
    '--branch',
    ref,
    '--quiet',
    'https://github.com/Shopify/dawn.git',
    dest,
  ],
  { stdio: 'inherit' },
);
// Keep only the theme files: no nested repo.
rmSync(path.join(dest, '.git'), { recursive: true, force: true });
console.log(`Dawn ${ref} ready in themes/dawn (not committed).`);
