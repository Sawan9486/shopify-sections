// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ROOT } from '../../scripts/lib/env.mjs';
import { themeProblem } from '../../scripts/lib/theme-guard.mjs';

const themes = [
  { id: '1', name: 'Shop', role: 'live' },
  { id: 2, name: 'Copy', role: 'unpublished' },
  { id: '3', name: 'Trial', role: 'demo' },
];

describe('themeProblem', () => {
  it('allows an unpublished theme only', () => {
    expect(themeProblem(themes, '2')).toBeNull();
    expect(themeProblem(themes, '1')).toContain('LIVE');
    expect(themeProblem(themes, '3')).toContain('demo');
    expect(themeProblem(themes, '4')).toContain('not on');
    expect(themeProblem([], '2')).toContain('not on');
  });
});

// The real scripts with a stand-in for pnpm: it writes down each call and contacts nothing.
describe.each(['dev.mjs', 'push.mjs'])('%s', (script) => {
  /** @type {string} */
  let bin;
  beforeEach(() => {
    bin = mkdtempSync(path.join(tmpdir(), 'guard-'));
  });
  afterEach(() => rmSync(bin, { recursive: true, force: true }));

  /** @param {string} answer What `theme list` prints @param {number} [status] */
  const run = (answer, status = 0) => {
    writeFileSync(path.join(bin, 'answer'), answer);
    writeFileSync(
      path.join(bin, 'pnpm'),
      `#!/bin/sh\necho "$*" >> "${bin}/calls"\ncat "${bin}/answer"\nexit ${status}\n`,
      { mode: 0o755 },
    );
    const { status: code, stderr } = spawnSync(
      process.execPath,
      [path.join(ROOT, 'scripts', script), 'witherod'],
      {
        encoding: 'utf8',
        env: {
          ...process.env,
          PATH: `${bin}:${process.env.PATH}`,
          WITHEROD_THEME_ID: '1',
          SHOPIFY_STORE: '',
          SHOPIFY_STOREFRONT_PASSWORD: 'made-up',
        },
      },
    );
    const calls = readFileSync(path.join(bin, 'calls'), 'utf8').trim().split('\n');
    return { code, stderr, calls };
  };

  it('refuses the live theme: it reads the list and does nothing else', () => {
    const { code, stderr, calls } = run(JSON.stringify({ themes }));
    expect(code).toBe(1);
    expect(stderr).toContain('LIVE');
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain('theme list');
  });

  it('does nothing when the list cannot be read', () => {
    for (const [answer, status] of /** @type {[string, number][]} */ ([
      ['', 1],
      ['not a list', 0],
      ['{}', 0],
    ])) {
      rmSync(path.join(bin, 'calls'), { force: true });
      const { code, calls } = run(answer, status);
      expect(code).toBe(1);
      expect(calls).toHaveLength(1);
    }
  });
});
