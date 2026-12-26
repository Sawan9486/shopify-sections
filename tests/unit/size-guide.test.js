import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { convert, unitName } from '../../pack/assets/sp-size-guide.js';

describe('size guide conversion', () => {
  it('matches the check values in DEMO_DATA.md', () => {
    expect([355, 475, 90, 300].map((v) => convert(String(v), 'ml', 'imperial'))).toEqual([
      '12',
      '16',
      '3',
      '10',
    ]);
    expect([9.5, 11.5, 12.5].map((v) => convert(String(v), 'cm', 'imperial'))).toEqual([
      '3.7',
      '4.5',
      '4.9',
    ]);
  });

  it('inches always show one decimal; fl oz are whole', () => {
    expect(convert('2.54', 'cm', 'imperial')).toBe('1.0');
    expect(convert('12.7', 'cm', 'imperial')).toBe('5.0');
    expect(convert('0', 'cm', 'imperial')).toBe('0.0');
    expect(convert('1000', 'ml', 'imperial')).toBe('34');
  });

  it('metric, other units and text stay as they are', () => {
    expect(convert('9.5', 'cm', 'metric')).toBe('9.5');
    expect(convert('4 in (10 cm)', '-', 'imperial')).toBe('4 in (10 cm)');
    expect(convert('n/a', 'cm', 'imperial')).toBe('n/a');
    expect(convert('', 'cm', 'imperial')).toBe('');
    expect([
      unitName('cm', 'imperial'),
      unitName('ml', 'imperial'),
      unitName('ml', 'metric'),
    ]).toEqual(['in', 'fl oz', 'ml']);
  });
});

describe('store data: the size guide agrees with the product page', () => {
  /** @type {{ entries: { rows: (string | number)[][], columns: string[] }[] }} */
  const { entries } = JSON.parse(readFileSync('store-data/metaobjects.json', 'utf8'));
  const csv = readFileSync('store-data/products.csv', 'utf8');
  const lines = csv.split('\n').filter((l) => /^[^,]+,[a-z0-9-]+,/.test(l));
  /** @param {string} name */
  const rowsOf = (name) =>
    entries.flatMap(({ rows, columns }) =>
      rows.filter((r) => r[0] === name).map((r) => ({ row: r, columns })),
    );

  it.each([
    ['Everyday Mug', 355, '9.5 h × 8.5 w, 11.5 w with handle'],
    ['Big Morning Mug', 475, '11 h × 9 w, 12.5 w with handle'],
    ['Espresso Cup', 90, '6 h × 6.5 w, 8.5 w with handle (each cup)'],
    ['Handleless Tumbler', 300, '10 h × 8 w'],
    ['Cereal Bowl', 650, '15 across × 6.5 h'],
    ['Noodle Bowl', 1100, '19 across × 8 h'],
    ['Wide Serving Bowl', 2800, '28 across × 9 h'],
    ['Dinner Plate', null, '27 across × 2.5 h'],
    ['Side Plate', null, '20 across × 2 h'],
    ['Ring Dish', null, '10 across × 2 h'],
    ['Bottle Vase', null, '26 h × 13 w; opening 3'],
    ['Seconds Mug', 355, '9.5 h × 8.5 w, 11.5 w with handle'],
  ])('%s', (name, capacity, dimensions) => {
    // The product page's text is really in the product data...
    expect(lines.length).toBeGreaterThan(0);
    expect(csv).toContain(dimensions);
    // ...and every number in it is in that piece's row of the guide.
    const [{ row }] = rowsOf(name);
    for (const n of dimensions.match(/\d+(\.\d+)?/g) ?? []) expect(row).toContain(Number(n));
    if (capacity) expect(row).toContain(capacity);
  });
});
