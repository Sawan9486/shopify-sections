#!/usr/bin/env node
// `pnpm format` writes; `pnpm format --check` only checks (used in CI and by lint).
import { spawnSync } from 'node:child_process';

const check = process.argv.includes('--check');
const r = spawnSync('prettier', [check ? '--check' : '--write', '.'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
process.exit(r.status ?? 1);
