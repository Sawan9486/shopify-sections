// The settings of a pack section, read from its own {% schema %} and the label file, so the docs
// can't drift from the code.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from './env.mjs';

/**
 * @typedef {{ id: string, label: string, type: string, default: string, info: string, options: string[] }} Setting
 * @typedef {{ name: string, settings: Setting[], blocks: { name: string, limit: number | null, settings: Setting[] }[], maxBlocks: number | null }} SectionSchema
 */

/** @type {Record<string, string>} what a merchant sees in the theme editor */
const TYPES = {
  checkbox: 'On/off',
  collection: 'Collection',
  color_scheme: 'Color scheme',
  image_picker: 'Image',
  inline_richtext: 'Text with links',
  range: 'Slider',
  richtext: 'Rich text',
  select: 'Choice',
  text: 'Text',
  textarea: 'Several lines',
  url: 'Link',
};

const labels = () =>
  JSON.parse(readFileSync(path.join(ROOT, 'pack/locales/en.default.schema.json'), 'utf8'));

/** @param {string} section "sp-faq" @returns {any} the raw schema JSON */
export function rawSchema(section) {
  const text = readFileSync(path.join(ROOT, 'pack/sections', `${section}.liquid`), 'utf8');
  const match = /{%-?\s*schema\s*-?%}([\s\S]*?){%-?\s*endschema/.exec(text);
  if (!match) throw new Error(`${section} has no schema`);
  return JSON.parse(match[1]);
}

/** @param {string} section @returns {SectionSchema} */
export function sectionSchema(section) {
  const all = labels();
  /** @param {string | undefined} text */
  const t = (text) => {
    if (!text?.startsWith('t:')) return text ?? '';
    const value = text
      .slice(2)
      .split('.')
      .reduce((o, key) => o?.[key], all);
    if (typeof value !== 'string') throw new Error(`${section}: no label for ${text}`);
    return value;
  };
  /** @param {any} s @returns {Setting} */
  const row = (s) => {
    const range = s.type === 'range' ? ` (${s.min}–${s.max}${s.unit ?? ''}, step ${s.step})` : '';
    if (!TYPES[s.type]) throw new Error(`${section}: no name for the setting type "${s.type}"`);
    const chosen = s.options?.find((/** @type {any} */ o) => o.value === s.default);
    let value = s.default ?? '';
    if (s.type === 'checkbox') value = s.default ? 'On' : 'Off';
    else if (chosen) value = t(chosen.label);
    else if (s.unit) value = `${s.default}${s.unit}`;
    return {
      id: s.id,
      label: t(s.label),
      type: TYPES[s.type] + range,
      default: String(value).replace(/<[^>]+>/g, ''),
      info: t(s.info),
      options: (s.options ?? []).map((/** @type {any} */ o) => t(o.label)),
    };
  };
  const schema = rawSchema(section);
  /** @param {any[] | undefined} list */
  const rows = (list) => (list ?? []).filter((s) => s.id).map(row);
  return {
    name: t(schema.name),
    settings: rows(schema.settings),
    maxBlocks: schema.max_blocks ?? null,
    blocks: (schema.blocks ?? []).map((/** @type {any} */ b) => ({
      name: t(b.name),
      limit: b.limit ?? null,
      settings: rows(b.settings),
    })),
  };
}
