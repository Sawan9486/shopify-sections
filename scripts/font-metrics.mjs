#!/usr/bin/env node
// Compute @font-face fallback overrides (size-adjust, ascent/descent/line-gap-override) so the
// swap from a local fallback font to the web font causes no layout shift.
// Same method as Fontaine/Capsize: match the average width of lowercase text weighted by
// English letter frequency, then express the web font's vertical metrics at that size.
//
//   node scripts/font-metrics.mjs <webfont.woff2|ttf> <fallback.woff2|ttf>
//
// Reads TTF/OTF and WOFF2 (Node's built-in Brotli). No dependencies.
import { readFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';

/** English letter frequency (%), plus space, as used for the weighted average width. */
const FREQ = {
  ' ': 18.0,
  a: 6.5,
  b: 1.2,
  c: 2.2,
  d: 3.4,
  e: 10.2,
  f: 1.8,
  g: 1.6,
  h: 4.9,
  i: 5.6,
  j: 0.1,
  k: 0.6,
  l: 3.3,
  m: 2.0,
  n: 5.6,
  o: 6.0,
  p: 1.5,
  q: 0.1,
  r: 4.8,
  s: 5.1,
  t: 7.3,
  u: 2.2,
  v: 0.8,
  w: 1.9,
  x: 0.1,
  y: 1.6,
  z: 0.1,
};

const WOFF2_TAGS = [
  'cmap',
  'head',
  'hhea',
  'hmtx',
  'maxp',
  'name',
  'OS/2',
  'post',
  'cvt ',
  'fpgm',
  'glyf',
  'loca',
  'prep',
  'CFF ',
  'VORG',
  'EBDT',
  'EBLC',
  'gasp',
  'hdmx',
  'kern',
  'LTSH',
  'PCLT',
  'VDMX',
  'vhea',
  'vmtx',
  'BASE',
  'GDEF',
  'GPOS',
  'GSUB',
  'EBSC',
  'JSTF',
  'MATH',
  'CBDT',
  'CBLC',
  'COLR',
  'CPAL',
  'SVG ',
  'sbix',
  'acnt',
  'avar',
  'bdat',
  'bloc',
  'bsln',
  'cvar',
  'fdsc',
  'feat',
  'fmtx',
  'fvar',
  'gvar',
  'hsty',
  'just',
  'lcar',
  'mort',
  'morx',
  'opbd',
  'prop',
  'trak',
  'Zapf',
  'Silf',
  'Glat',
  'Gloc',
  'Feat',
  'Sill',
];

/**
 * @param {Buffer} buf
 * @returns {Map<string, Buffer>}
 */
function tables(buf) {
  const sig = buf.toString('latin1', 0, 4);
  /** @type {Map<string, Buffer>} */
  const out = new Map();
  if (sig === 'wOF2') {
    const numTables = buf.readUInt16BE(12);
    let p = 48;
    /** @returns {number} */
    const base128 = () => {
      let v = 0;
      for (let i = 0; i < 5; i++) {
        const b = buf[p++];
        v = v * 128 + (b & 0x7f);
        if (!(b & 0x80)) return v;
      }
      throw new Error('bad UIntBase128');
    };
    const dir = [];
    for (let i = 0; i < numTables; i++) {
      const flags = buf[p++];
      const tag =
        (flags & 0x3f) === 63 ? buf.toString('latin1', p, (p += 4)) : WOFF2_TAGS[flags & 0x3f];
      const version = flags >> 6;
      const length = base128();
      const transformed = tag === 'glyf' || tag === 'loca' ? version !== 3 : version !== 0;
      const stored = transformed ? base128() : length;
      dir.push({ tag, stored });
    }
    const data = brotliDecompressSync(buf.subarray(p));
    let off = 0;
    for (const t of dir) {
      out.set(t.tag, data.subarray(off, off + t.stored));
      off += t.stored;
    }
    // A transformed hmtx still starts with flags + advance widths; normalise it.
    return out;
  }
  const numTables = buf.readUInt16BE(4);
  for (let i = 0; i < numTables; i++) {
    const rec = 12 + i * 16;
    const tag = buf.toString('latin1', rec, rec + 4);
    const offset = buf.readUInt32BE(rec + 8);
    const length = buf.readUInt32BE(rec + 12);
    out.set(tag, buf.subarray(offset, offset + length));
  }
  return out;
}

/**
 * Map a code point to a glyph ID with a format 4 cmap subtable.
 * @param {Buffer} cmap
 * @returns {(cp: number) => number}
 */
function cmapLookup(cmap) {
  const n = cmap.readUInt16BE(2);
  for (let i = 0; i < n; i++) {
    const platform = cmap.readUInt16BE(4 + i * 8);
    const encoding = cmap.readUInt16BE(6 + i * 8);
    const offset = cmap.readUInt32BE(8 + i * 8);
    if (cmap.readUInt16BE(offset) !== 4 || (!(platform === 3 && encoding === 1) && platform !== 0))
      continue;
    const t = cmap.subarray(offset);
    const segX2 = t.readUInt16BE(6);
    const ends = 14;
    const starts = ends + segX2 + 2;
    const deltas = starts + segX2;
    const ranges = deltas + segX2;
    return (cp) => {
      for (let s = 0; s < segX2; s += 2) {
        if (cp > t.readUInt16BE(ends + s)) continue;
        const start = t.readUInt16BE(starts + s);
        if (cp < start) return 0;
        const delta = t.readInt16BE(deltas + s);
        const ro = t.readUInt16BE(ranges + s);
        if (!ro) return (cp + delta) & 0xffff;
        const g = t.readUInt16BE(ranges + s + ro + (cp - start) * 2);
        return g ? (g + delta) & 0xffff : 0;
      }
      return 0;
    };
  }
  throw new Error('No format 4 cmap');
}

/**
 * @param {string} file
 */
export function metrics(file) {
  const t = tables(readFileSync(file));
  const head = /** @type {Buffer} */ (t.get('head'));
  const hhea = /** @type {Buffer} */ (t.get('hhea'));
  const os2 = /** @type {Buffer} */ (t.get('OS/2'));
  let hmtx = /** @type {Buffer} */ (t.get('hmtx'));
  const upm = head.readUInt16BE(18);
  const numH = hhea.readUInt16BE(34);
  // WOFF2 transformed hmtx: one flags byte, then the advance widths.
  if (hmtx.length < numH * 4) hmtx = hmtx.subarray(1);
  const step = hmtx.length >= numH * 4 ? 4 : 2;
  const glyph = cmapLookup(/** @type {Buffer} */ (t.get('cmap')));
  /** @param {number} g */
  const advance = (g) => hmtx.readUInt16BE(Math.min(g, numH - 1) * step);
  let sum = 0;
  let weight = 0;
  for (const [ch, f] of Object.entries(FREQ)) {
    sum += advance(glyph(/** @type {number} */ (ch.codePointAt(0)))) * f;
    weight += f;
  }
  const useTypo = (os2.readUInt16BE(62) & 0x80) !== 0;
  return {
    upm,
    ascent: useTypo ? os2.readInt16BE(68) : hhea.readInt16BE(4),
    descent: useTypo ? os2.readInt16BE(70) : hhea.readInt16BE(6),
    lineGap: useTypo ? os2.readInt16BE(72) : hhea.readInt16BE(8),
    xWidthAvg: sum / weight,
  };
}

/**
 * @param {ReturnType<typeof metrics>} web
 * @param {ReturnType<typeof metrics>} fallback
 */
export function overrides(web, fallback) {
  const sizeAdjust = web.xWidthAvg / web.upm / (fallback.xWidthAvg / fallback.upm);
  /** @param {number} v */
  const pct = (v) => `${((v / web.upm / sizeAdjust) * 100).toFixed(2)}%`;
  return {
    'size-adjust': `${(sizeAdjust * 100).toFixed(2)}%`,
    'ascent-override': pct(web.ascent),
    'descent-override': pct(Math.abs(web.descent)),
    'line-gap-override': pct(web.lineGap),
  };
}

if (process.argv.length === 4) {
  const [web, fallback] = process.argv.slice(2).map(metrics);
  console.log({ web, fallback });
  console.log(overrides(web, fallback));
}
