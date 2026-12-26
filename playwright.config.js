// E2E against the local `shopify theme dev` previews (pnpm dev:witherod, pnpm dev:dawn).
// The previews proxy the password-protected dev store; the CLI handles the storefront
// password, so tests never see it.
import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

if (existsSync('.env')) process.loadEnvFile('.env');

export default defineConfig({
  testDir: 'tests/e2e',
  // Traces and failure shots go one level down: Playwright empties outputDir on every run,
  // and the named screenshots in test-results/ must survive for review.
  outputDir: 'test-results/playwright',
  // One worker, no parallel files.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 30_000,
  reporter: [['list']],
  globalSetup: './tests/e2e/global-setup.js',
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    locale: 'en-US',
    timezoneId: 'America/New_York',
  },
  projects: [
    {
      name: 'witherod',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: process.env.E2E_BASE_URL_WITHEROD || 'http://127.0.0.1:9292',
      },
    },
    {
      name: 'dawn',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: process.env.E2E_BASE_URL_DAWN || 'http://127.0.0.1:9293',
      },
    },
  ],
});
