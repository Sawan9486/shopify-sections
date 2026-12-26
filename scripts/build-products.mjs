#!/usr/bin/env node
// pnpm products:build: write store-data/products.csv from the catalogue below (DEMO_DATA.md section 4).
// Image columns are filled from store-data/credits.json: each product photo is uploaded to
// Content > Files first, so its URL is the shop's file CDN path plus the file name.
// Override the base with IMAGE_BASE_URL if Shopify serves the files elsewhere.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from './lib/env.mjs';
import { stringifyCsv } from './lib/csv.mjs';

export const IMAGE_BASE_URL =
  process.env.IMAGE_BASE_URL || 'https://witherod-kiln-demo.myshopify.com/cdn/shop/files/';

/** Columns from Shopify's current product template, in its order (help.shopify.com, 19 Dec 2026). */
export const COLUMNS = [
  'Title',
  'URL handle',
  'Description',
  'Vendor',
  'Product category',
  'Type',
  'Tags',
  'Published on online store',
  'Status',
  'SKU',
  'Option1 name',
  'Option1 value',
  'Option2 name',
  'Option2 value',
  'Price',
  'Compare-at price',
  'Charge tax',
  'Inventory tracker',
  'Inventory quantity',
  'Continue selling when out of stock',
  'Weight value (grams)',
  'Weight unit for display',
  'Requires shipping',
  'Fulfillment service',
  'Product image URL',
  'Image position',
  'Image alt text',
  'Gift card',
  'SEO title',
  'SEO description',
];

/** Product metafields that the CSV can carry. `custom.size_guide` (a single metaobject
 * reference) is not a CSV-supported type, so the setup checklist sets it in the admin. */
export const METAFIELDS = /** @type {const} */ ([
  ['Size guide highlight', 'size_guide_highlight', (/** @type {Product} */ p) => p.highlight],
  [
    'Capacity ml',
    'capacity_ml',
    (/** @type {Product} */ p) => (p.capacity ? String(p.capacity) : ''),
  ],
  ['Dimensions cm', 'dimensions_cm', (/** @type {Product} */ p) => p.dimensions],
  ['Care', 'care', (/** @type {Product} */ p) => p.care],
  [
    'Bundle eligible',
    'bundle_eligible',
    (/** @type {Product} */ p) => (p.bundle ? 'TRUE' : 'FALSE'),
  ],
]).map(([name, key, value]) => ({
  key,
  value,
  column: `${name} (product.metafields.custom.${key})`,
}));

const GLAZE_KILN = {
  'Shino White': 'gas',
  'Speckled Oat': 'electric',
  'Creek Celadon': 'gas',
  'Rutile Blue': 'electric',
  'Ash Green': 'electric',
  'Iron Red': 'gas',
  Tenmoku: 'gas',
};

const DISHWARE_CARE = 'Dishwasher and microwave safe';

/**
 * @typedef {{ option1: string, option2?: string, price: number, qty: number, grams: number }} Variant
 * @typedef {{
 *   handle: string, title: string, type: string, code: string, description: string,
 *   options: string[], variants: Variant[], bundle: boolean, sizeGuide: string | null,
 *   highlight: string, capacity?: number, dimensions: string, care: string, dishware: boolean
 * }} Product
 */

/**
 * Glaze-only products: every variant shares the price and weight.
 * @param {number} price
 * @param {number} grams
 * @param {[string, number][]} glazes
 * @returns {Variant[]}
 */
const byGlaze = (price, grams, glazes) =>
  glazes.map(([option1, qty]) => ({ option1, price, qty, grams }));

/** @type {Product[]} */
export const PRODUCTS = [
  {
    handle: 'everyday-mug',
    title: 'Everyday Mug',
    type: 'Mug',
    code: 'MUG-EVERYDAY',
    description:
      'Our most-made mug. Holds a full 12 oz pour-over with room for milk. The handle fits three fingers, and the foot is left unglazed so you can see the clay. Dishwasher and microwave safe.',
    options: ['Glaze'],
    variants: byGlaze(38, 380, [
      ['Shino White', 12],
      ['Rutile Blue', 9],
      ['Tenmoku', 0],
      ['Speckled Oat', 14],
    ]),
    bundle: true,
    sizeGuide: 'mugs-and-cups',
    highlight: 'Everyday Mug',
    capacity: 355,
    dimensions: '9.5 h × 8.5 w, 11.5 w with handle',
    care: DISHWARE_CARE,
    dishware: true,
  },
  {
    handle: 'big-morning-mug',
    title: 'Big Morning Mug',
    type: 'Mug',
    code: 'MUG-BIGMORNING',
    description:
      'For the second cup you pour into the first. A taller, wider Everyday Mug with a thumb rest on the handle. Dishwasher and microwave safe.',
    options: ['Glaze'],
    variants: byGlaze(44, 460, [
      ['Creek Celadon', 8],
      ['Iron Red', 6],
      ['Shino White', 10],
    ]),
    bundle: true,
    sizeGuide: 'mugs-and-cups',
    highlight: 'Big Morning Mug',
    capacity: 475,
    dimensions: '11 h × 9 w, 12.5 w with handle',
    care: DISHWARE_CARE,
    dishware: true,
  },
  {
    handle: 'espresso-cups-pair',
    title: 'Espresso Cups, Pair',
    type: 'Cup',
    code: 'CUP-ESPRESSO',
    description:
      'Two small cups with a thick wall that keeps a double shot hot. Sold as a matching pair from the same kiln.',
    options: ['Glaze'],
    variants: byGlaze(46, 340, [
      ['Tenmoku', 7],
      ['Rutile Blue', 5],
    ]),
    bundle: false,
    sizeGuide: 'mugs-and-cups',
    highlight: 'Espresso Cup',
    capacity: 90,
    dimensions: '6 h × 6.5 w, 8.5 w with handle (each cup)',
    care: DISHWARE_CARE,
    dishware: true,
  },
  {
    handle: 'handleless-tumbler',
    title: 'Handleless Tumbler',
    type: 'Cup',
    code: 'CUP-TUMBLER',
    description:
      'Water, wine, cold brew. Throwing lines left on the outside for grip. Dishwasher safe.',
    options: ['Glaze'],
    variants: byGlaze(32, 300, [
      ['Ash Green', 11],
      ['Speckled Oat', 9],
      ['Rutile Blue', 7],
    ]),
    bundle: true,
    sizeGuide: 'mugs-and-cups',
    highlight: 'Handleless Tumbler',
    capacity: 300,
    dimensions: '10 h × 8 w',
    care: DISHWARE_CARE,
    dishware: true,
  },
  {
    handle: 'cereal-bowl',
    title: 'Cereal Bowl',
    type: 'Bowl',
    code: 'BOWL-CEREAL',
    description:
      'Steep sides so the spoon finds the last bit. Fits cereal, soup or a big salad for one. Dishwasher and microwave safe.',
    options: ['Glaze'],
    variants: byGlaze(36, 420, [
      ['Shino White', 15],
      ['Creek Celadon', 8],
      ['Tenmoku', 6],
    ]),
    bundle: true,
    sizeGuide: 'bowls',
    highlight: 'Cereal Bowl',
    capacity: 650,
    dimensions: '15 across × 6.5 h',
    care: DISHWARE_CARE,
    dishware: true,
  },
  {
    handle: 'noodle-bowl',
    title: 'Noodle Bowl',
    type: 'Bowl',
    code: 'BOWL-NOODLE',
    description:
      'Wide and deep enough for ramen with the egg on top. Glazed inside and out, unglazed foot ring.',
    options: ['Glaze'],
    variants: byGlaze(52, 640, [
      ['Rutile Blue', 6],
      ['Iron Red', 4],
    ]),
    bundle: false,
    sizeGuide: 'bowls',
    highlight: 'Noodle Bowl',
    capacity: 1100,
    dimensions: '19 across × 8 h',
    care: DISHWARE_CARE,
    dishware: true,
  },
  {
    handle: 'wide-serving-bowl',
    title: 'Wide Serving Bowl',
    type: 'Bowl',
    code: 'BOWL-SERVING',
    description:
      'A shallow bowl for a table of six. Salad, pasta, a pile of peaches. Hand wash recommended because of the size.',
    options: ['Glaze'],
    variants: byGlaze(120, 1600, [
      ['Speckled Oat', 4],
      ['Ash Green', 2],
    ]),
    bundle: false,
    sizeGuide: 'bowls',
    highlight: 'Wide Serving Bowl',
    capacity: 2800,
    dimensions: '28 across × 9 h',
    care: 'Hand wash recommended',
    dishware: false,
  },
  {
    handle: 'dinner-plate',
    title: 'Dinner Plate',
    type: 'Plate',
    code: 'PLATE-DINNER',
    description:
      'A flat centre and a low rim that stops peas escaping. Stacks well. Dishwasher and microwave safe.',
    options: ['Glaze'],
    variants: byGlaze(48, 720, [
      ['Shino White', 18],
      ['Ash Green', 10],
      ['Tenmoku', 8],
    ]),
    bundle: false,
    sizeGuide: 'plates-and-dishes',
    highlight: 'Dinner Plate',
    dimensions: '27 across × 2.5 h',
    care: DISHWARE_CARE,
    dishware: true,
  },
  {
    handle: 'side-plate',
    title: 'Side Plate',
    type: 'Plate',
    code: 'PLATE-SIDE',
    description:
      'Toast, cake, a sandwich cut in half. Same rim as the dinner plate, so they match.',
    options: ['Glaze'],
    variants: byGlaze(34, 450, [
      ['Shino White', 16],
      ['Creek Celadon', 9],
      ['Speckled Oat', 12],
    ]),
    bundle: true,
    sizeGuide: 'plates-and-dishes',
    highlight: 'Side Plate',
    dimensions: '20 across × 2 h',
    care: DISHWARE_CARE,
    dishware: true,
  },
  {
    handle: 'ring-dish',
    title: 'Ring Dish',
    type: 'Dish',
    code: 'DISH-RING',
    description: 'A small dish for rings, keys or a bar of soap. Sold out until the next kiln.',
    options: ['Glaze'],
    variants: byGlaze(24, 120, [
      ['Creek Celadon', 0],
      ['Iron Red', 0],
    ]),
    bundle: true,
    sizeGuide: 'plates-and-dishes',
    highlight: 'Ring Dish',
    dimensions: '10 across × 2 h',
    care: DISHWARE_CARE,
    dishware: true,
  },
  {
    handle: 'bud-vase',
    title: 'Bud Vase',
    type: 'Vase',
    code: 'VASE-BUD',
    description:
      'One stem, maybe two. A narrow neck keeps it upright. Glazed inside so it holds water.',
    options: ['Size', 'Glaze'],
    variants: [
      { option1: 'Short', option2: 'Rutile Blue', price: 28, qty: 10, grams: 220 },
      { option1: 'Short', option2: 'Shino White', price: 28, qty: 8, grams: 220 },
      { option1: 'Tall', option2: 'Rutile Blue', price: 34, qty: 5, grams: 300 },
      { option1: 'Tall', option2: 'Shino White', price: 34, qty: 0, grams: 300 },
    ],
    bundle: true,
    sizeGuide: 'vases',
    highlight: 'Bud Vase, Short',
    dimensions: 'Short 10 h × 7 w; Tall 16 h × 7.5 w; opening 1.5',
    care: 'Hand wash',
    dishware: false,
  },
  {
    handle: 'bottle-vase',
    title: 'Bottle Vase',
    type: 'Vase',
    code: 'VASE-BOTTLE',
    description:
      "A tall bottle for dried grasses or a single branch. Heavy at the base so it doesn't tip.",
    options: ['Glaze'],
    variants: byGlaze(86, 980, [
      ['Tenmoku', 3],
      ['Creek Celadon', 4],
    ]),
    bundle: false,
    sizeGuide: 'vases',
    highlight: 'Bottle Vase',
    dimensions: '26 h × 13 w; opening 3',
    care: 'Hand wash',
    dishware: false,
  },
  {
    handle: 'hanging-planter',
    title: 'Hanging Planter',
    type: 'Planter',
    code: 'PLANTER-HANGING',
    description:
      "Glazed inside, raw clay outside. The cork plug comes out if you'd rather water and drain in the sink.",
    options: ['Size', 'Glaze'],
    variants: [
      { option1: 'For 4 in pot', option2: 'Speckled Oat', price: 58, qty: 6, grams: 520 },
      { option1: 'For 4 in pot', option2: 'Ash Green', price: 58, qty: 5, grams: 520 },
      { option1: 'For 6 in pot', option2: 'Speckled Oat', price: 72, qty: 4, grams: 800 },
      { option1: 'For 6 in pot', option2: 'Ash Green', price: 72, qty: 3, grams: 800 },
    ],
    bundle: false,
    sizeGuide: 'planters',
    highlight: 'Hanging, for 4 in pot',
    dimensions: '4 in: inner 11 × 9 deep, 11 h; 6 in: inner 16 × 12 deep, 14 h',
    care: 'Hand wash. Includes 1 m cotton cord and a cork plug',
    dishware: false,
  },
  {
    handle: 'footed-planter',
    title: 'Footed Planter with Saucer',
    type: 'Planter',
    code: 'PLANTER-FOOTED',
    description:
      'Three small feet lift it off the saucer so the roots never sit in water. Drainage hole. Saucer included.',
    options: ['Size', 'Glaze'],
    variants: [
      { option1: 'Small, for 4 in pot', option2: 'Shino White', price: 42, qty: 9, grams: 600 },
      { option1: 'Small, for 4 in pot', option2: 'Iron Red', price: 42, qty: 6, grams: 600 },
      { option1: 'Medium, for 6 in pot', option2: 'Shino White', price: 64, qty: 5, grams: 1100 },
      { option1: 'Medium, for 6 in pot', option2: 'Iron Red', price: 64, qty: 4, grams: 1100 },
      { option1: 'Large, for 8 in pot', option2: 'Shino White', price: 88, qty: 3, grams: 1800 },
      { option1: 'Large, for 8 in pot', option2: 'Iron Red', price: 88, qty: 2, grams: 1800 },
    ],
    bundle: false,
    sizeGuide: 'planters',
    highlight: 'Footed, Small',
    dimensions:
      'S: inner 11 × 10 deep, 13 h; M: inner 16 × 14 deep, 17 h; L: inner 21 × 18 deep, 22 h',
    care: 'Hand wash',
    dishware: false,
  },
  {
    handle: 'pour-over-dripper',
    title: 'Pour-Over Dripper',
    type: 'Coffee',
    code: 'COFFEE-DRIPPER',
    description: 'Three ribs inside let the coffee drain evenly. One hole. Fits #2 paper filters.',
    options: ['Glaze'],
    variants: byGlaze(54, 410, [
      ['Tenmoku', 6],
      ['Shino White', 7],
    ]),
    bundle: false,
    // No size guide: tests the size guide's empty state.
    sizeGuide: null,
    highlight: '',
    dimensions: '9 h × 12 across the top; sits on mugs up to 9.5 w',
    care: '',
    dishware: false,
  },
  {
    handle: 'seconds-mug',
    title: 'Seconds Mug',
    type: 'Mug',
    code: 'MUG-SECONDS',
    description:
      'A small glaze run, a pinhole or an uneven rim. Fully usable and food safe. Glaze chosen at random from what we have.',
    options: ['Glaze'],
    variants: [{ option1: 'Mixed glazes', price: 24, qty: 3, grams: 380 }],
    bundle: false,
    sizeGuide: 'mugs-and-cups',
    highlight: 'Seconds Mug',
    capacity: 355,
    dimensions: '9.5 h × 8.5 w, 11.5 w with handle',
    care: '',
    dishware: false,
  },
];

/** @param {string} s */
const slug = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/**
 * @param {Product} p
 * @returns {string[]}
 */
export function tagsFor(p) {
  const glazes = new Set(
    p.variants.map((v) => (p.options[0] === 'Glaze' ? v.option1 : (v.option2 ?? ''))),
  );
  const tags = [`type-${slug(p.type)}`];
  if (p.bundle) tags.push('bundle');
  const kilns = new Set();
  for (const g of glazes) {
    const kiln = GLAZE_KILN[/** @type {keyof typeof GLAZE_KILN} */ (g)];
    if (!kiln) continue;
    tags.push(`glaze-${slug(g)}`);
    kilns.add(`${kiln}-kiln`);
  }
  tags.push(...[...kilns].sort());
  if (p.dishware) tags.push('dishwasher-safe', 'microwave-safe');
  return tags;
}

/** Short SKU codes for option values. */
const SKU_CODES = {
  'Shino White': 'SHINO',
  'Speckled Oat': 'OAT',
  'Creek Celadon': 'CELADON',
  'Rutile Blue': 'RUTILE',
  'Ash Green': 'ASH',
  'Iron Red': 'IRON',
  Tenmoku: 'TENMOKU',
  'Mixed glazes': 'MIXED',
  Short: 'SHORT',
  Tall: 'TALL',
  'For 4 in pot': '4IN',
  'For 6 in pot': '6IN',
  'Small, for 4 in pot': 'S',
  'Medium, for 6 in pot': 'M',
  'Large, for 8 in pot': 'L',
};

/**
 * SKU pattern from DEMO_DATA.md: SWK-<TYPE>-<PRODUCT>-<OPTIONS>.
 * @param {Variant} v
 * @param {Product} p
 */
export function skuFor(v, p) {
  const codes = [v.option1, v.option2].filter(Boolean).map((o) => {
    const code = SKU_CODES[/** @type {keyof typeof SKU_CODES} */ (o)];
    if (!code) throw new Error(`No SKU code for option value "${o}"`);
    return code;
  });
  return ['SWK', p.code, ...codes].join('-');
}

/**
 * @typedef {{ file: string, product?: string | null, alt?: string }} Credit
 * @param {Credit[]} credits
 * @returns {string[][]}
 */
export function buildRows(credits = []) {
  const header = [...COLUMNS, ...METAFIELDS.map((m) => m.column)];
  /** @type {string[][]} */
  const rows = [header];
  for (const p of PRODUCTS) {
    const images = credits.filter((c) => c.product === p.handle);
    const lines = Math.max(p.variants.length, images.length);
    for (let i = 0; i < lines; i++) {
      const v = p.variants[i];
      const img = images[i];
      /** @type {Record<string, string>} */
      const r = { 'URL handle': p.handle };
      if (i === 0) {
        Object.assign(r, {
          Title: p.title,
          Description: `<p>${p.description}</p>`,
          Vendor: 'Witherod Kiln',
          Type: p.type,
          Tags: tagsFor(p).join(', '),
          'Published on online store': 'TRUE',
          Status: 'active',
          'Gift card': 'FALSE',
          ...Object.fromEntries(METAFIELDS.map((m) => [m.column, m.value(p)])),
        });
      }
      if (v) {
        Object.assign(r, {
          SKU: skuFor(v, p),
          'Option1 name': p.options[0],
          'Option1 value': v.option1,
          'Option2 name': p.options[1] ?? '',
          'Option2 value': v.option2 ?? '',
          Price: v.price.toFixed(2),
          'Charge tax': 'TRUE',
          'Inventory tracker': 'shopify',
          'Inventory quantity': String(v.qty),
          'Continue selling when out of stock': 'deny',
          'Weight value (grams)': String(v.grams),
          'Weight unit for display': 'g',
          'Requires shipping': 'TRUE',
          'Fulfillment service': 'manual',
        });
      }
      if (img) {
        Object.assign(r, {
          'Product image URL': IMAGE_BASE_URL + img.file.split('/').pop(),
          'Image position': String(i + 1),
          'Image alt text': img.alt ?? '',
        });
      }
      rows.push(header.map((h) => r[h] ?? ''));
    }
  }
  return rows;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const creditsPath = path.join(ROOT, 'store-data', 'credits.json');
  /** @type {Credit[]} */
  const credits = existsSync(creditsPath)
    ? (JSON.parse(readFileSync(creditsPath, 'utf8')).images ?? [])
    : [];
  const rows = buildRows(credits);
  writeFileSync(path.join(ROOT, 'store-data', 'products.csv'), stringifyCsv(rows));
  console.log(
    `Wrote store-data/products.csv: ${PRODUCTS.length} products, ${rows.length - 1} rows, ` +
      `${credits.filter((c) => c.product).length} product images.`,
  );
}
