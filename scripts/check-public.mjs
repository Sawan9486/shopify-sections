#!/usr/bin/env node
// pnpm check:public <word-list> [ref]: is everything a ref would publish fit to be public?
// Reads every commit the ref reaches: its message, its people, every path and every version of
// every file. The word list stays outside the repository, and a hit names the entry's line in
// that list, not the word, so the output can be shared.
//
// Word list: one entry per line. "# ..." is a comment, "re:..." a regular expression, anything
// else a whole word or phrase. Case never matters.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadEnv } from './lib/env.mjs';

/** @typedef {{ name: string, re: RegExp, always?: boolean }} Rule */

/** @type {Rule[]} */
export const PATTERNS = [
  { name: 'private key', re: /-----BEGIN [A-Z ]*PRIVATE KEY/ },
  { name: 'Shopify token', re: /\bshp(?:at|ca|pa|ss|ua|tka)_[A-Za-z0-9]{16,}/ },
  { name: 'GitHub token', re: /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{30,})/ },
  { name: 'API key', re: /\bsk-[A-Za-z0-9_-]{24,}|\bAIza[\w-]{30,}|\bAKIA[A-Z0-9]{16}\b/ },
  { name: 'Slack token', re: /\bxox[abprs]-[\w-]{10,}/ },
  { name: 'signed token', re: /\beyJ[\w-]{15,}\.eyJ[\w-]{15,}\./ },
  { name: 'password or token with a value', re: /^[ \t]*[A-Z_]*(?:PASSWORD|TOKEN|SECRET)=\S+/m },
  {
    name: 'email address',
    re: /\b[\w.+-]+@(?!(?:[\w-]+\.)*example\.com\b|users\.noreply\.github\.com\b)(?:[a-z0-9-]+\.)+[a-z]{2,}\b/i,
  },
  {
    name: 'IP address',
    re: /(?<![\d.])(?!127\.|0\.0\.0\.0)(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?![\d.])/,
  },
];

/** @param {string} text @returns {Rule[]} */
export function readWords(text) {
  return text.split(/\r?\n/).flatMap((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return [];
    const name = `word list, line ${i + 1}`;
    if (line.startsWith('re:')) return [{ name, re: new RegExp(line.slice(3), 'i') }];
    const word = line.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
    return [{ name, re: new RegExp(`(?<![a-z0-9])${word}(?![a-z0-9])`, 'i') }];
  });
}

/**
 * Where each rule first matches. Pictures and fonts hold short words by chance, so in binary
 * files only matches of six characters or more count.
 * @param {string} text @param {Rule[]} rules @param {boolean} [binary]
 */
export function search(text, rules, binary = false) {
  return rules.flatMap(({ name, re, always }) => {
    const all = text.matchAll(new RegExp(re.source, `${re.flags}g`));
    for (const match of all)
      if (!binary || always || match[0].length >= 6)
        return [{ name, line: text.slice(0, match.index).split('\n').length }];
    return [];
  });
}

/** @param {string} cwd @param {string} ref @param {Rule[]} words */
export function checkRef(cwd, ref, words) {
  /** @param {string[]} args */
  const git = (...args) =>
    execFileSync('git', args, { cwd, maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'pipe'] });
  const rules = [...words, ...PATTERNS];
  // An address or a NAME=value line can't be told from noise in a picture.
  const forBinary = rules.filter((r) => !/address|value/.test(r.name));
  /** @type {string[]} */ const hits = [];
  const commits = git('rev-list', ref, '--').toString().split('\n').filter(Boolean);
  /** @type {Map<string, string>} */ const blobs = new Map();
  /** @type {Set<string>} */ const paths = new Set();
  for (const commit of commits) {
    const short = commit.slice(0, 7);
    const about = git('show', '-s', '--format=%an%n%ae%n%cn%n%ce%n%B', commit).toString();
    for (const hit of search(about, rules))
      hits.push(`commit ${short}, message or people: ${hit.name}`);
    for (const entry of git('ls-tree', '-r', '-z', commit).toString().split('\0').filter(Boolean)) {
      const [info, file] = entry.split('\t');
      const [, type, id] = info.split(' ');
      paths.add(file);
      if (type === 'blob' && !blobs.has(id)) blobs.set(id, `${file} (${short})`);
    }
  }
  for (const file of paths)
    for (const hit of search(file, rules)) hits.push(`the file name ${file}: ${hit.name}`);
  for (const [id, where] of blobs) {
    const data = git('cat-file', 'blob', id);
    const binary = data.subarray(0, 8000).includes(0);
    const text = data.toString(binary ? 'latin1' : 'utf8');
    for (const hit of search(text, binary ? forBinary : rules, binary))
      hits.push(`${where}${binary ? '' : `, line ${hit.line}`}: ${hit.name}`);
  }
  return { hits, commits: commits.length, files: blobs.size };
}

function main() {
  const [list, ref = 'HEAD'] = process.argv.slice(2).filter((arg) => arg !== '--');
  if (!list || !existsSync(list)) {
    console.error(
      'Usage: pnpm check:public <word-list> [ref]\nThe word list is not in this repository.',
    );
    process.exit(2);
  }
  const words = readWords(readFileSync(list, 'utf8'));
  if (!words.length) {
    console.error('The word list is empty, so nothing would be checked.');
    process.exit(2);
  }
  // When this machine knows the store's password, look for that too. It is never printed.
  loadEnv();
  const secret = process.env.SHOPIFY_STOREFRONT_PASSWORD?.trim();
  if (secret) {
    const re = new RegExp(secret.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    words.push({ name: 'the store password', re, always: true });
  }
  const { hits, commits, files } = checkRef(process.cwd(), ref, words);
  for (const hit of hits) console.error(hit);
  console.log(
    `${ref}: ${commits} commit(s), ${files} file version(s), ${words.length} words and ${PATTERNS.length} patterns` +
      `${secret ? ', store password included' : ', store password not known here'}. ${hits.length} hit(s).`,
  );
  process.exit(hits.length ? 1 : 0);
}

if (import.meta.url === pathToFileURL(path.resolve(process.argv[1] ?? '')).href) main();
