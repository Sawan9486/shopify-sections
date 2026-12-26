#!/usr/bin/env node
// pnpm schema-to-md [section]: print a section's settings as Markdown tables (all by default).
// The docs site builds its tables from the same function (scripts/lib/schema.mjs).
import path from 'node:path';
import { ROOT } from './lib/env.mjs';
import { sectionSchema } from './lib/schema.mjs';
import { sectionNames } from './lib/section-files.mjs';

/** @param {string} text */
const cell = (text) => text.replaceAll('|', '\\|').replaceAll('\n', ' ') || '–';

/** @param {import('./lib/schema.mjs').Setting[]} settings */
function table(settings) {
  const rows = settings.map((s) => {
    const about = [s.info, s.options.length ? `Options: ${s.options.join(', ')}.` : ''];
    return `| ${cell(s.label)} | \`${s.id}\` | ${s.type} | ${cell(s.default)} | ${cell(about.filter(Boolean).join(' '))} |`;
  });
  return [
    '| Setting | ID | Type | Default | Notes |',
    '| --- | --- | --- | --- | --- |',
    ...rows,
  ].join('\n');
}

const names = sectionNames(path.join(ROOT, 'pack'));
const only = process.argv[2];
if (only && !names.includes(only)) {
  console.error(`No section called "${only}". Choose one of: ${names.join(', ')}`);
  process.exit(1);
}
for (const name of only ? [only] : names) {
  const schema = sectionSchema(name);
  console.log(`## ${schema.name} (\`${name}\`)\n\n${table(schema.settings)}\n`);
  for (const block of schema.blocks) {
    const limit = block.limit ?? schema.maxBlocks;
    console.log(
      `### ${block.name} block${limit ? ` (up to ${limit})` : ''}\n\n${table(block.settings)}\n`,
    );
  }
}
