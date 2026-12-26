// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** @type {{ headers: { source: string, headers: { key: string, value: string }[] }[] }} */
const config = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'));
const everywhere = config.headers.filter((rule) => rule.source === '/(.*)');
const sent = new Map(everywhere.flatMap((rule) => rule.headers.map((h) => [h.key, h.value])));

describe('security headers of the docs site', () => {
  it.each([
    ['X-Content-Type-Options', 'nosniff'],
    ['X-Frame-Options', 'DENY'],
    ['Referrer-Policy', 'strict-origin-when-cross-origin'],
  ])('sends %s on every page', (key, value) => {
    expect(sent.get(key)).toBe(value);
  });

  it('allows files from this site only, and nothing inline', () => {
    const policy = (sent.get('Content-Security-Policy') ?? '').split('; ');
    expect(policy.sort()).toEqual([
      "base-uri 'none'",
      "default-src 'none'",
      "font-src 'self'",
      "form-action 'none'",
      "frame-ancestors 'none'",
      "img-src 'self'",
      "media-src 'self'",
      "script-src 'self'",
      "style-src 'self'",
    ]);
  });

  it('turns off every browser feature the site does not use', () => {
    const features = (sent.get('Permissions-Policy') ?? '').split(', ');
    expect(features.filter((f) => !f.endsWith('=()'))).toEqual([
      'clipboard-write=(self)', // the Copy buttons
      'fullscreen=(self)', // the recordings
      'picture-in-picture=(self)',
    ]);
    for (const name of ['camera', 'microphone', 'geolocation', 'payment', 'usb'])
      expect(features).toContain(`${name}=()`);
  });
});
