#!/usr/bin/env node
// pnpm products:validate: check store-data/products.csv, credits.json, images/ and metaobjects.json
// before they are imported. Exits 1 with a list of problems.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from './lib/env.mjs';
import { readRecords } from './lib/csv.mjs';

export const REQUIRED_COLUMNS = [
  'Title',
  'URL handle',
  'Description',
  'Vendor',
  'Type',
  'Tags',
  'Published on online store',
  'Status',
  'SKU',
  'Option1 name',
  'Option1 value',
  'Price',
  'Inventory tracker',
  'Inventory quantity',
  'Continue selling when out of stock',
  'Weight value (grams)',
  'Product image URL',
  'Image position',
  'Image alt text',
];

export const LICENCES = ['Unsplash License', 'Pexels License'];
// credits.json as delivered with the approved photos (23 Dec 2026): "source" for the photo page,
// bare file names, no "alt" (Shopify falls back to the product title). The older
// "source_url" and "images/<file>" forms are still accepted.
const CREDIT_FIELDS = ['file', 'use', 'author', 'licence'];
/** @param {string} f */
const base = (f) => f.split('/').pop() ?? f;
const METAFIELD_HEADER = /^[^()]+ \(product\.metafields\.[a-z0-9_]+\.[a-z0-9_]+\)$/;

/**
 * @typedef {{ file: string, use?: string, product?: string | null, alt?: string, author?: string,
 *   source?: string, source_url?: string, licence?: string }} Credit
 * @typedef {{ handle: string, columns: string[], column_units: string[], rows: unknown[][] }} SizeGuide
 * @param {{ csv: string, credits: Credit[], imageFiles: string[], sizeGuides: SizeGuide[] }} input
 * @returns {{ errors: string[], stats: Record<string, number> }}
 */
export function validate({ csv, credits, imageFiles, sizeGuides }) {
  /** @type {string[]} */
  const errors = [];
  const { header, records } = readRecords(csv);

  for (const col of REQUIRED_COLUMNS) {
    if (!header.includes(col)) errors.push(`Missing column "${col}"`);
  }
  if (new Set(header).size !== header.length) errors.push('Duplicate column names');
  for (const h of header) {
    if (h.includes('metafields') && !METAFIELD_HEADER.test(h)) {
      errors.push(`Metafield column "${h}" is not "Name (product.metafields.namespace.key)"`);
    }
  }
  if (/[“”‘’]/.test(header.join())) errors.push('Curly quotes in the header row');

  /** @type {Map<string, { title: string, variants: Record<string, string>[], images: string[] }>} */
  const products = new Map();
  const skus = new Set();
  records.forEach((r, i) => {
    const line = i + 2;
    const handle = r['URL handle'];
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(handle))
      errors.push(`Line ${line}: bad handle "${handle}"`);
    let p = products.get(handle);
    if (!p) {
      if (!r.Title) errors.push(`Line ${line}: first row of "${handle}" has no Title`);
      p = { title: r.Title, variants: [], images: [] };
      products.set(handle, p);
    } else if (r.Title) {
      errors.push(
        `Line ${line}: "${handle}" repeats Title on a later row (or the handle is reused)`,
      );
    }
    if (r['Product image URL']) p.images.push(r['Product image URL']);
    if (!r['Option1 value']) return; // image-only row
    p.variants.push(r);
    const price = Number(r.Price);
    if (!(price > 0)) errors.push(`Line ${line}: price "${r.Price}" must be above 0`);
    if (r['Inventory tracker'] !== 'shopify') {
      errors.push(`Line ${line}: Inventory tracker must be "shopify" so stock is tracked`);
    }
    if (!/^\d+$/.test(r['Inventory quantity'])) {
      errors.push(`Line ${line}: Inventory quantity "${r['Inventory quantity']}" is not set`);
    }
    if (!/^\d+$/.test(r['Weight value (grams)'] ?? '')) {
      errors.push(`Line ${line}: weight must be whole grams`);
    }
    if (!r.SKU) errors.push(`Line ${line}: no SKU`);
    else if (skus.has(r.SKU)) errors.push(`Line ${line}: duplicate SKU ${r.SKU}`);
    skus.add(r.SKU);
  });

  let soldOutVariants = 0;
  let soldOutProducts = 0;
  for (const [handle, p] of products) {
    if (!p.variants.length) {
      errors.push(`"${handle}" has no variants`);
      continue;
    }
    const combos = p.variants.map((v) => `${v['Option1 value']}/${v['Option2 value'] ?? ''}`);
    if (new Set(combos).size !== combos.length) errors.push(`"${handle}" repeats an option value`);
    const zero = p.variants.filter((v) => v['Inventory quantity'] === '0').length;
    soldOutVariants += zero;
    if (zero === p.variants.length) soldOutProducts++;
  }
  if (soldOutVariants < 1) errors.push('No sold-out variant (inventory 0) to test with');
  if (soldOutProducts < 1) errors.push('No fully sold-out product to test with');

  // Every image has a credit, and every credit has its file.
  const credited = new Map(credits.map((c) => [base(c.file || ''), c]));
  const files = imageFiles.map(base);
  for (const f of imageFiles) {
    if (!credited.has(base(f))) errors.push(`Image ${f} has no entry in credits.json`);
  }
  for (const c of credits) {
    for (const k of CREDIT_FIELDS) {
      if (!c[/** @type {keyof Credit} */ (k)])
        errors.push(`credits.json: ${c.file || '?'} has no "${k}"`);
    }
    if (c.licence && !LICENCES.includes(c.licence)) {
      errors.push(
        `credits.json: ${c.file} licence "${c.licence}" is not one of ${LICENCES.join(', ')}`,
      );
    }
    const source = c.source || c.source_url;
    if (!source) errors.push(`credits.json: ${c.file || '?'} has no "source"`);
    if (source && !/^https:\/\/(unsplash\.com|www\.pexels\.com)\//.test(source)) {
      errors.push(`credits.json: ${c.file} source is not an Unsplash or Pexels photo page`);
    }
    if (c.file && !files.includes(base(c.file)))
      errors.push(`credits.json: ${c.file} is missing from images/`);
    if (c.product && !products.has(c.product))
      errors.push(`credits.json: ${c.file} names unknown product "${c.product}"`);
  }
  for (const [handle, p] of products) {
    for (const url of p.images) {
      const name = url.split('/').pop()?.split('?')[0] ?? '';
      if (!imageFiles.some((f) => f.split('/').pop() === name)) {
        errors.push(`"${handle}" image ${name} is not in images/ (or not credited)`);
      }
    }
  }

  // Size guides: shape, and every highlight row exists in some guide.
  const rowLabels = new Set();
  for (const g of sizeGuides) {
    if (g.columns.length !== g.column_units.length) {
      errors.push(
        `Size guide ${g.handle}: ${g.columns.length} columns but ${g.column_units.length} units`,
      );
    }
    g.rows.forEach((row, i) => {
      if (!Array.isArray(row) || row.length !== g.columns.length) {
        errors.push(`Size guide ${g.handle}: row ${i + 1} does not have ${g.columns.length} cells`);
      } else rowLabels.add(row[0]);
      g.column_units.forEach((u, j) => {
        if (u && u !== '-' && Array.isArray(row) && typeof row[j] !== 'number') {
          errors.push(
            `Size guide ${g.handle}: row ${i + 1} column "${g.columns[j]}" must be a number`,
          );
        }
      });
    });
  }
  const highlightCol = header.find((h) => h.endsWith('.size_guide_highlight)'));
  if (highlightCol) {
    for (const r of records) {
      const v = r[highlightCol];
      if (v && !rowLabels.has(v))
        errors.push(`"${r['URL handle']}" highlight "${v}" is not a size guide row`);
    }
  }

  return {
    errors,
    stats: {
      products: products.size,
      variants: [...products.values()].reduce((n, p) => n + p.variants.length, 0),
      soldOutVariants,
      soldOutProducts,
      images: imageFiles.length,
      sizeGuides: sizeGuides.length,
    },
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = path.join(ROOT, 'store-data');
  const imagesDir = path.join(dir, 'images');
  const imageFiles = existsSync(imagesDir)
    ? readdirSync(imagesDir)
        .filter((f) => /\.(jpe?g|png|webp)$/i.test(f))
        .map((f) => `images/${f}`)
    : [];
  const { errors, stats } = validate({
    csv: readFileSync(path.join(dir, 'products.csv'), 'utf8'),
    credits: JSON.parse(readFileSync(path.join(dir, 'credits.json'), 'utf8')).images,
    imageFiles,
    sizeGuides: JSON.parse(readFileSync(path.join(dir, 'metaobjects.json'), 'utf8')).entries,
  });
  console.log(
    Object.entries(stats)
      .map(([k, v]) => `${k} ${v}`)
      .join(', '),
  );
  if (errors.length) {
    console.error(errors.map((e) => `✗ ${e}`).join('\n'));
    process.exit(1);
  }
  console.log('products.csv, credits.json and metaobjects.json are valid.');
}
