import { describe, expect, it } from 'vitest';
import {
  canPick,
  cartItems,
  changeVariant,
  countOf,
  dropSoldOut,
  totals,
} from '../../pack/assets/sp-bundle-builder.js';

/** @param {number} id @param {object} [more] */
const variant = (id, more = {}) => ({
  id,
  title: `V${id}`,
  available: true,
  price: 3800,
  stock: 3,
  image: null,
  ...more,
});
const products = [
  {
    handle: 'mug',
    title: 'Mug',
    variants: [variant(1), variant(2, { stock: 1 }), variant(3, { available: false })],
  },
  { handle: 'vase', title: 'Vase', variants: [variant(4, { price: 2800 })] },
  { handle: 'plate', title: 'Plate', variants: [variant(5, { price: 3400 })] },
  { handle: 'bowl', title: 'Bowl', variants: [variant(6, { price: 3333 })] },
];
const once = { size: 3, duplicates: false };
const many = { size: 3, duplicates: true };
const mug = { handle: 'mug', id: 1 };
const vase = { handle: 'vase', id: 4 };
const plate = { handle: 'plate', id: 5 };
const bowl = { handle: 'bowl', id: 6 };

describe('bundle rules', () => {
  it('picks up to the size, never past it', () => {
    expect(canPick(products, [], mug, once)).toBe(true);
    expect(canPick(products, [mug, vase], plate, once)).toBe(true);
    expect(canPick(products, [mug, vase, plate], bowl, once)).toBe(false);
  });

  it('without duplicates a product counts once, whatever the variant', () => {
    expect(canPick(products, [mug], mug, once)).toBe(false);
    expect(canPick(products, [mug], { handle: 'mug', id: 2 }, once)).toBe(false);
  });

  it('with duplicates the stock is the limit', () => {
    expect(canPick(products, [mug, mug], mug, many)).toBe(true);
    const last = { handle: 'mug', id: 2 };
    expect(canPick(products, [], last, many)).toBe(true);
    expect(canPick(products, [last], last, many)).toBe(false);
    expect(countOf([mug, last, mug], 1)).toBe(2);
  });

  it('sold-out and unknown variants cannot be picked', () => {
    expect(canPick(products, [], { handle: 'mug', id: 3 }, many)).toBe(false);
    expect(canPick(products, [], { handle: 'mug', id: 99 }, many)).toBe(false);
    expect(canPick(products, [], { handle: 'nope', id: 1 }, many)).toBe(false);
  });

  it('a picked product follows its variant picker, in place', () => {
    const other = { handle: 'mug', id: 2 };
    expect(changeVariant(products, [vase, mug], other)).toEqual([vase, other]);
    expect(changeVariant(products, [vase], other)).toEqual([vase]);
    expect(changeVariant(products, [mug], { handle: 'mug', id: 3 })).toEqual([mug]);
  });

  it('after a failed add: keeps what is left, drops only the surplus', () => {
    expect(dropSoldOut([mug, vase, plate], new Map([[1, 0]]))).toEqual({
      kept: [vase, plate],
      lost: [mug],
    });
    expect(dropSoldOut([mug, mug, mug], new Map([[1, 2]]))).toEqual({
      kept: [mug, mug],
      lost: [mug],
    });
    expect(dropSoldOut([mug], new Map())).toEqual({ kept: [mug], lost: [] });
  });
});

describe('bundle money', () => {
  it('matches the worked example in DEMO_DATA.md (2 mugs and a vase)', () => {
    expect(totals(products, [mug, mug, vase], 15, 3)).toEqual({
      subtotal: 10400,
      saving: 1560,
      total: 8840,
    });
  });

  it('promises nothing before the bundle is full', () => {
    expect(totals(products, [mug, vase], 15, 3)).toEqual({
      subtotal: 6600,
      saving: 0,
      total: 6600,
    });
    expect(totals(products, [], 15, 3)).toEqual({ subtotal: 0, saving: 0, total: 0 });
  });

  it('rounds to whole cents', () => {
    // 15% of $33.33 is 499.95 cents.
    expect(totals(products, [bowl, bowl, bowl], 15, 3)).toEqual({
      subtotal: 9999,
      saving: 1500,
      total: 8499,
    });
  });

  it('one cart line per variant, all with the bundle id', () => {
    expect(cartItems([mug, vase, mug], 'b1')).toEqual([
      { id: 1, quantity: 2, properties: { _bundle_id: 'b1' } },
      { id: 4, quantity: 1, properties: { _bundle_id: 'b1' } },
    ]);
  });
});
