// Proves the Vitest + happy-dom setup: a custom element can be defined and rendered.
import { describe, expect, it } from 'vitest';

describe('test setup', () => {
  it('runs in a DOM with custom elements', () => {
    class SpSample extends HTMLElement {
      connectedCallback() {
        this.textContent = 'Fired to cone 6';
      }
    }
    customElements.define('sp-sample', SpSample);
    document.body.innerHTML = '<sp-sample></sp-sample>';
    expect(document.querySelector('sp-sample')?.textContent).toBe('Fired to cone 6');
  });

  it('has Intl time zone support for the countdown later', () => {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      timeZoneName: 'short',
    }).formatToParts(new Date(Date.UTC(2026, 11, 12, 12)));
    expect(parts.find((p) => p.type === 'timeZoneName')?.value).toBe('EST');
  });
});
