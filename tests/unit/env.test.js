import { afterEach, describe, expect, it } from 'vitest';
import { cliEnv, STORE } from '../../scripts/lib/env.mjs';

const KEY = 'SHOPIFY_CLI_THEME_TOKEN';
const saved = process.env[KEY];

afterEach(() => {
  if (saved === undefined) delete process.env[KEY];
  else process.env[KEY] = saved;
});

describe('cliEnv', () => {
  it('turns analytics off and pins the store', () => {
    const env = cliEnv();
    expect(env.SHOPIFY_CLI_NO_ANALYTICS).toBe('1');
    expect(env.SHOPIFY_FLAG_STORE).toBe(STORE);
  });

  it('drops an empty or blank theme token, so the normal login is used', () => {
    process.env[KEY] = '';
    expect(KEY in cliEnv()).toBe(false);
    process.env[KEY] = '   ';
    expect(KEY in cliEnv()).toBe(false);
    expect(KEY in cliEnv({ [KEY]: '' })).toBe(false);
  });

  it('keeps a theme token that has a value', () => {
    process.env[KEY] = 'placeholder-not-a-real-token';
    expect(cliEnv()[KEY]).toBe('placeholder-not-a-real-token');
  });
});
