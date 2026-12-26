import { beforeEach, describe, expect, it } from 'vitest';
import { optionGroups, selectOptions } from '../../pack/assets/sp-sticky-atc.js';

const radios = `
  <fieldset><legend>Size</legend>
    <input type="radio" name="s" value="Short" checked><input type="radio" name="s" value="Tall">
  </fieldset>
  <fieldset><legend>Glaze</legend>
    <input type="radio" name="g" value="Rutile Blue" checked><input type="radio" name="g" value="Shino White">
  </fieldset>
  <fieldset><legend>No options here</legend><input type="text"></fieldset>`;
const selects = `
  <select name="options[Size]"><option>Short</option><option>Tall</option></select>
  <select name="options[Glaze]"><option>Rutile Blue</option><option>Shino White</option></select>
  <select name="country"><option>US</option></select>`;

describe('sticky bar: setting the theme’s own option controls', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('radios: picks both options and reports the last one that changed', () => {
    document.body.innerHTML = radios;
    const changed = selectOptions(optionGroups(document), ['Tall', 'Shino White']);
    expect(/** @type {HTMLInputElement} */ (changed).value).toBe('Shino White');
    const checked = [...document.querySelectorAll('input:checked')];
    expect(checked.map((el) => /** @type {HTMLInputElement} */ (el).value)).toEqual([
      'Tall',
      'Shino White',
    ]);
  });

  it('selects: works the same and leaves other selects alone', () => {
    document.body.innerHTML = selects;
    expect(optionGroups(document)).toHaveLength(2);
    const changed = selectOptions(optionGroups(document), ['Tall', 'Rutile Blue']);
    expect(/** @type {HTMLSelectElement} */ (changed).name).toBe('options[Size]');
  });

  it('touches nothing when the controls do not match the variant', () => {
    document.body.innerHTML = radios;
    expect(selectOptions(optionGroups(document), ['Tall'])).toBeNull();
    expect(selectOptions(optionGroups(document), ['Tall', 'Pink'])).toBeNull();
    expect(document.querySelectorAll('input:checked')[0].getAttribute('value')).toBe('Short');
  });
});
