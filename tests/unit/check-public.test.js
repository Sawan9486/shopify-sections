import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { PATTERNS, checkRef, readWords, search } from '../../scripts/check-public.mjs';

const words = readWords('# invented words\nplanted word\nre:wom+bat');

describe('check-public: a published ref', () => {
  /** @type {string} */ let dir;
  /** @param {string[]} args */
  const git = (...args) =>
    execFileSync(
      'git',
      [
        '-c',
        'user.name=Rowan',
        '-c',
        'user.email=rowan@example.com',
        '-c',
        'commit.gpgsign=false',
        ...args,
      ],
      { cwd: dir, stdio: 'pipe' },
    );
  /** @param {string} file @param {string} text @param {string} message */
  const commit = (file, text, message) => {
    writeFileSync(path.join(dir, file), text);
    git('add', '.');
    git('commit', '-q', '-m', message);
  };
  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'check-public-'));
    git('init', '-q');
    commit('a.txt', 'Mail hello@shop.example.com', 'First');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  test('a clean one passes', () => {
    expect(checkRef(dir, 'HEAD', words)).toEqual({ hits: [], commits: 1, files: 1 });
  });

  test('a word in a file fails, also after it was removed again', () => {
    commit('b.txt', 'one\ntwo Planted\nword three', 'Second');
    commit('b.txt', 'one', 'Third');
    const { hits } = checkRef(dir, 'HEAD', words);
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatch(/^b\.txt \(\w{7}\), line 2: word list, line 2$/);
  });

  test('a word in a message or a file name fails', () => {
    commit('wommbat.txt', 'x', 'About the planted word');
    const { hits } = checkRef(dir, 'HEAD', words);
    expect(hits).toHaveLength(2);
    expect(hits.join()).not.toContain('planted');
  });
});

test('check-public: key patterns', () => {
  /** @param {string} text */
  const names = (text) => search(text, PATTERNS).map((hit) => hit.name);
  expect(names(`shp${'at'}_${'a1'.repeat(16)}`)).toEqual(['Shopify token']);
  expect(names(`someone@${'gmail'}.com`)).toEqual(['email address']);
  expect(names(`-----BEGIN ${'OPENSSH'} PRIVATE KEY-----`)).toEqual(['private key']);
  expect(names(`STORE_${'PASSWORD'}=abc`)).toEqual(['password or token with a value']);
  expect(names(`ip ${[8, 8, 4, 4].join('.')}`)).toEqual(['IP address']);
  expect(
    names('a@b.example.com 1+a@users.noreply.github.com @shopify/cli@5.2.8 127.0.0.1'),
  ).toEqual([]);
  expect(names('STORE_PASSWORD=\nNEXT=1')).toEqual([]);
});
