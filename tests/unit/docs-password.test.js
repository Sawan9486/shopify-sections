import { describe, expect, it } from 'vitest';
import { DEMO_PAGE, passwordProblems } from '../../scripts/lib/docs-password.mjs';

// Made-up values.
const store = 'example-store-word';
const shown = 'example-shown-word';
/** @param {Record<string, string>} pages */
const files = (pages) => Object.entries(pages).map(([name, text]) => ({ name, text }));

describe('passwordProblems', () => {
  it('finds the store password on every page, the demo page included', () => {
    const site = files({ [DEMO_PAGE]: `<b>${store}</b>`, 'index.html': store });
    expect(passwordProblems(site, { store })).toHaveLength(2);
  });

  it('allows the shown password on the demo page only', () => {
    const demo = { [DEMO_PAGE]: `<b>${shown}</b>` };
    expect(passwordProblems(files(demo), { store, shown })).toEqual([]);
    expect(passwordProblems(files(demo), { store: shown, shown })).toEqual([]);
    const leak = passwordProblems(files({ ...demo, 'a.js': shown }), { store: shown, shown });
    expect(leak).toHaveLength(1);
    expect(leak[0]).toMatch(/^a\.js /);
    expect(passwordProblems(files({ ...demo, 'a.js': shown }), { shown })).toHaveLength(1);
  });

  it('still refuses another store password on the demo page', () => {
    const site = files({ [DEMO_PAGE]: `${shown} ${store}` });
    expect(passwordProblems(site, { store, shown })).toHaveLength(1);
  });

  it('says when the demo page was built without the password', () => {
    expect(passwordProblems(files({ [DEMO_PAGE]: 'Coming soon' }), { shown })).toHaveLength(1);
  });

  it('knows the escaped form, never repeats a password, and ignores empty ones', () => {
    const odd = `it's <a&b>`;
    const site = files({ 'index.html': 'it&#39;s &lt;a&amp;b&gt;' });
    const [problem] = passwordProblems(site, { store: odd });
    expect(problem).toContain('index.html');
    expect(problem).not.toContain('a&');
    expect(passwordProblems(site, { store: ' ', shown: '' })).toEqual([]);
  });
});
