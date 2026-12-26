// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { findHex } from '../../scripts/check-hex.mjs';

describe('findHex', () => {
  it('finds hex colours in CSS but not in comments', () => {
    expect(findHex('a { color: #9c4426; } /* #ffffff */', '.css')).toEqual(['#9c4426']);
  });

  it('checks only the style parts of Liquid', () => {
    const liquid = [
      '<a href="#main">Skip</a>',
      '<p>Rutile Blue #3F6B7A</p>',
      '<span style="color: #abc"></span>',
      '{% stylesheet %} .x { background: #f6f6f7; } {% endstylesheet %}',
      '{% style %} .y { color: var(--ink); } {% endstyle %}',
    ].join('\n');
    expect(findHex(liquid, '.liquid').sort()).toEqual(['#abc', '#f6f6f7']);
  });

  it('ignores ids and entities that look like hex', () => {
    expect(findHex('.x { grid-area: a; } #add { } &#x2013;', '.css')).toEqual(['#add']);
    expect(findHex('<b style="content: \'&#x2013;\'"></b>', '.liquid')).toEqual([]);
  });
});
