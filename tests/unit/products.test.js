// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseCsv, stringifyCsv } from '../../scripts/lib/csv.mjs';
import { buildRows, PRODUCTS, skuFor, tagsFor } from '../../scripts/build-products.mjs';
import { validate } from '../../scripts/validate-products.mjs';

const sizeGuides = JSON.parse(
  readFileSync(new URL('../../store-data/metaobjects.json', import.meta.url), 'utf8'),
).entries;

/** @param {string[][]} rows */
const input = (rows, extra = {}) => ({
  csv: stringifyCsv(rows),
  credits: [],
  imageFiles: [],
  sizeGuides,
  ...extra,
});

describe('csv', () => {
  it('round-trips quotes, commas and newlines', () => {
    const rows = [
      ['a', 'b, c', 'say "hi"'],
      ['line\nbreak', '', 'x'],
    ];
    expect(parseCsv(stringifyCsv(rows))).toEqual(rows);
  });

  it('rejects an unclosed quote', () => {
    expect(() => parseCsv('a,"b\n')).toThrow(/Unclosed/);
  });
});

describe('catalogue', () => {
  it('has the 16 products and test states from DEMO_DATA.md', () => {
    expect(PRODUCTS).toHaveLength(16);
    const mug = PRODUCTS.find((p) => p.handle === 'everyday-mug');
    expect(mug?.variants.find((v) => v.option1 === 'Tenmoku')?.qty).toBe(0);
    const ring = PRODUCTS.find((p) => p.handle === 'ring-dish');
    expect(ring?.variants.every((v) => v.qty === 0)).toBe(true);
    expect(PRODUCTS.find((p) => p.handle === 'pour-over-dripper')?.sizeGuide).toBeNull();
  });

  it('builds SKUs and tags to the documented patterns', () => {
    const vase = /** @type {import('../../scripts/build-products.mjs').Product} */ (
      PRODUCTS.find((p) => p.handle === 'bud-vase')
    );
    expect(skuFor(vase.variants[3], vase)).toBe('SWK-VASE-BUD-TALL-SHINO');
    expect(tagsFor(vase)).toEqual(
      expect.arrayContaining(['bundle', 'type-vase', 'glaze-rutile-blue', 'gas-kiln']),
    );
    expect(tagsFor(vase)).not.toContain('dishwasher-safe');
  });

  it('the generated CSV passes validation', () => {
    const { errors, stats } = validate(input(buildRows()));
    expect(errors).toEqual([]);
    expect(stats).toMatchObject({ products: 16, variants: 46, soldOutProducts: 1 });
  });
});

describe('validate', () => {
  it('catches a zero price, missing inventory and a duplicate SKU', () => {
    const rows = buildRows();
    const h = rows[0];
    rows[1][h.indexOf('Price')] = '0.00';
    rows[2][h.indexOf('Inventory quantity')] = '';
    rows[3][h.indexOf('SKU')] = rows[4][h.indexOf('SKU')];
    const { errors } = validate(input(rows));
    expect(errors.join('\n')).toMatch(/price "0.00"/);
    expect(errors.join('\n')).toMatch(/Inventory quantity "" is not set/);
    expect(errors.join('\n')).toMatch(/duplicate SKU/);
  });

  it('needs a fully sold-out product', () => {
    const rows = buildRows();
    const h = rows[0];
    for (const r of rows.slice(1)) {
      if (r[h.indexOf('URL handle')] === 'ring-dish') r[h.indexOf('Inventory quantity')] = '1';
    }
    expect(validate(input(rows)).errors).toContain('No fully sold-out product to test with');
  });

  it('needs a credit for every image, and a file for every credit', () => {
    const credit = {
      file: 'images/everyday-mug.jpg',
      use: 'product',
      product: 'everyday-mug',
      alt: 'A mug',
      author: 'Someone',
      source_url: 'https://unsplash.com/photos/abc',
      licence: 'Unsplash License',
    };
    const rows = buildRows([credit]);
    expect(validate(input(rows, { credits: [credit] })).errors).toContain(
      'credits.json: images/everyday-mug.jpg is missing from images/',
    );
    expect(validate(input(rows, { imageFiles: ['images/everyday-mug.jpg'] })).errors).toContain(
      'Image images/everyday-mug.jpg has no entry in credits.json',
    );
    expect(
      validate(input(rows, { credits: [credit], imageFiles: ['images/everyday-mug.jpg'] })).errors,
    ).toEqual([]);
    const premium = { ...credit, licence: 'Unsplash+' };
    expect(
      validate(input(rows, { credits: [premium], imageFiles: [credit.file] })).errors.join(),
    ).toMatch(/not one of/);
  });

  it('accepts the delivered credits format: bare file names, "source", no alt', () => {
    const credit = {
      file: 'home-hero.jpg',
      use: 'Home page top photo',
      author: 'Someone',
      source: 'https://unsplash.com/photos/abc',
      licence: 'Unsplash License',
    };
    const rows = buildRows();
    expect(
      validate(input(rows, { credits: [credit], imageFiles: ['images/home-hero.jpg'] })).errors,
    ).toEqual([]);
    const noSource = { ...credit, source: '' };
    expect(
      validate(input(rows, { credits: [noSource], imageFiles: ['images/home-hero.jpg'] })).errors,
    ).toContain('credits.json: home-hero.jpg has no "source"');
  });
});
