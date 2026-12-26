// ESLint flat config. JS only; Liquid is formatted by Prettier and checked by Theme Check.
import js from '@eslint/js';
import globals from 'globals';

export default [
  {
    ignores: [
      'node_modules/**',
      'themes/dawn/**',
      // Synced copies of pack/ files: lint the source in pack/ instead.
      'themes/*/assets/sp-*',
      'test-results/**',
      'playwright-report/**',
      'docs-site/**',
    ],
  },
  js.configs.recommended,
  {
    // Storefront code: plain ES2020 modules in the browser, no build step.
    files: ['pack/assets/**/*.js', 'themes/witherod/assets/**/*.js'],
    languageOptions: {
      ecmaVersion: 2020,
      sourceType: 'module',
      globals: { ...globals.browser, Shopify: 'readonly' },
    },
  },
  {
    files: ['scripts/**/*.mjs', '*.config.js', 'tests/**/*.js'],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: { ...globals.node },
    },
  },
  {
    // Unit tests run in happy-dom; e2e and capture code also runs callbacks in the browser.
    files: ['tests/unit/**/*.js', 'tests/e2e/**/*.js', 'scripts/capture-*.mjs'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
  {
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      eqeqeq: ['error', 'always'],
      'no-var': 'error',
      'prefer-const': 'error',
    },
  },
];
