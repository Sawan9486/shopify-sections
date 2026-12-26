import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  formatRemaining,
  isValidZone,
  nextDate,
  zonedWallTimeToUtc,
} from '../../pack/assets/sp-announcement-countdown.js';

/** @param {[string, string, string]} args */
const iso = (...args) => {
  const ms = zonedWallTimeToUtc(...args);
  return ms === null ? null : new Date(ms).toISOString();
};
const NY = 'America/New_York';
const M = 60_000;
const H = 60 * M;
const D = 24 * H;

describe('zonedWallTimeToUtc', () => {
  it('reads the demo deadline as New York winter time', () => {
    expect(iso('2027-01-08', '10:00', NY)).toBe('2027-01-08T15:00:00.000Z');
  });

  it('US clocks go forward (14 Mar 2027): offset changes that day', () => {
    expect(iso('2027-03-13', '23:59', NY)).toBe('2027-03-14T04:59:00.000Z');
    expect(iso('2027-03-14', '01:59', NY)).toBe('2027-03-14T06:59:00.000Z');
    expect(iso('2027-03-14', '03:00', NY)).toBe('2027-03-14T07:00:00.000Z');
    expect(iso('2027-03-14', '23:59', NY)).toBe('2027-03-15T03:59:00.000Z');
  });

  it('a skipped time moves on by the skipped hour (02:30 becomes 03:30)', () => {
    expect(iso('2027-03-14', '02:30', NY)).toBe('2027-03-14T07:30:00.000Z');
  });

  it('US clocks go back (7 Nov 2027): a repeated time is the first one', () => {
    expect(iso('2027-11-07', '00:30', NY)).toBe('2027-11-07T04:30:00.000Z');
    expect(iso('2027-11-07', '01:30', NY)).toBe('2027-11-07T05:30:00.000Z');
    expect(iso('2027-11-07', '02:00', NY)).toBe('2027-11-07T07:00:00.000Z');
    expect(iso('2027-11-07', '23:59', NY)).toBe('2027-11-08T04:59:00.000Z');
  });

  it('Asia/Kolkata: half-hour offset, no DST', () => {
    expect(iso('2027-03-14', '10:00', 'Asia/Kolkata')).toBe('2027-03-14T04:30:00.000Z');
    expect(iso('2027-11-07', '10:00', 'Asia/Kolkata')).toBe('2027-11-07T04:30:00.000Z');
  });

  it('Pacific/Auckland: far ahead of UTC, so the UTC date is the day before', () => {
    expect(iso('2027-01-08', '10:00', 'Pacific/Auckland')).toBe('2027-01-07T21:00:00.000Z');
    expect(iso('2027-07-08', '10:00', 'Pacific/Auckland')).toBe('2027-07-07T22:00:00.000Z');
  });

  it('handles midnight and a leap day', () => {
    expect(iso('2028-02-29', '00:00', 'UTC')).toBe('2028-02-29T00:00:00.000Z');
  });

  it.each([
    ['', '10:00', NY],
    ['2027-02-30', '10:00', NY],
    ['2027-13-01', '10:00', NY],
    ['12/12/2027', '10:00', NY],
    ['2027-1-8', '10:00', NY],
    ['2027-01-08', '24:00', NY],
    ['2027-01-08', '10am', NY],
    ['2027-01-08', '10:00', 'Mars/Olympus'],
    ['2027-01-08', '10:00', ''],
  ])('rejects %j %j %j', (date, time, zone) => {
    expect(zonedWallTimeToUtc(date, time, zone)).toBeNull();
  });
});

describe('isValidZone', () => {
  it('accepts IANA names only', () => {
    expect(isValidZone('Asia/Kathmandu')).toBe(true);
    expect(isValidZone('New York')).toBe(false);
    expect(isValidZone('')).toBe(false);
    expect(isValidZone(undefined)).toBe(false);
  });
});

describe('formatRemaining', () => {
  it('days, hours, minutes; drops leading zeros only', () => {
    expect(formatRemaining(2 * D + 4 * H + 12 * M, 'dhm')).toBe('2d 4h 12m');
    expect(formatRemaining(2 * D, 'dhm')).toBe('2d 0h 0m');
    expect(formatRemaining(4 * H + 5 * M, 'dhm')).toBe('4h 5m');
    expect(formatRemaining(61_000, 'dhm')).toBe('2m');
    expect(formatRemaining(1, 'dhm')).toBe('1m');
    expect(formatRemaining(-5, 'dhm')).toBe('0m');
  });

  it('seconds only in the final hour, only when asked', () => {
    expect(formatRemaining(H - 1000, 'dhm', { seconds: true })).toBe('59m 59s');
    expect(formatRemaining(H, 'dhm', { seconds: true })).toBe('1h 0m');
    expect(formatRemaining(9_000, 'dhm', { seconds: true })).toBe('0m 9s');
    expect(formatRemaining(H - 1000, 'dhm')).toBe('1h 0m');
  });

  it('days as text never overstates the days left', () => {
    expect(formatRemaining(3 * D + 5 * H, 'days_text')).toBe('in 3 days');
    expect(formatRemaining(3 * D - M, 'days_text')).toBe('in 2 days');
    expect(formatRemaining(D, 'days_text')).toBe('in 1 day');
    expect(formatRemaining(5 * H + M, 'days_text')).toBe('in 5 hours');
    expect(formatRemaining(12 * M, 'days_text')).toBe('in 12 minutes');
    expect(formatRemaining(3 * D, 'days_text', { lang: 'es' })).toBe('dentro de 3 días');
  });

  it('uses the unit letters it is given', () => {
    expect(formatRemaining(D + H + M, 'dhm', { units: ['T', 'S', 'M', 's'] })).toBe('1T 1S 1M');
  });
});

describe('<sp-countdown>', () => {
  const deadline = Date.UTC(2027, 0, 8, 15);
  /** @param {string} attrs @param {string[][]} dates */
  const mount = (attrs = '', dates = [['2027-01-08 10:00', 'Fri 8 Jan', '10:00 am']]) => {
    // Built detached, then attached: happy-dom would connect the element before its children.
    const box = document.createElement('div');
    box.innerHTML = `
      <sp-countdown data-dates='${JSON.stringify(dates)}' data-zone="${NY}" data-format="dhm"
        data-label="Opens" data-units="d h m s" data-key="k" ${attrs}>
        <span data-message>Before <i data-when="1">x</i></span><span data-timer><time data-value></time></span>
        <button data-dismiss></button><template data-expired>After</template>
        <p data-warning data-expired-text="over" data-zone-text="zone" hidden></p>
      </sp-countdown>`;
    document.body.replaceChildren(box);
    return /** @type {HTMLElement} */ (document.querySelector('sp-countdown'));
  };
  /** @param {HTMLElement} el */
  const value = (el) => el.querySelector('[data-value]');

  beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
  });
  afterEach(() => {
    document.body.innerHTML = '';
    delete (/** @type {any} */ (window).Shopify);
    vi.useRealTimers();
  });

  it('counts, then swaps the message exactly at the deadline', () => {
    vi.setSystemTime(deadline - 90_000);
    const el = mount('data-after="message"');
    expect(value(el)?.textContent).toBe('2m');
    expect(value(el)?.getAttribute('aria-label')).toMatch(/^Opens /);
    vi.advanceTimersByTime(30_000);
    expect(value(el)?.textContent).toBe('1m');
    vi.advanceTimersByTime(59_999);
    expect(el.querySelector('[data-message]')?.textContent).toBe('Before Fri 8 Jan');
    vi.advanceTimersByTime(1);
    expect(el.querySelector('[data-message]')?.textContent).toBe('After');
    expect(el.querySelector('[data-timer]')).toBeNull();
    expect(vi.getTimerCount(), 'no timer left running').toBe(0);
  });

  it('closes when set to hide, and leaves no timer', () => {
    vi.setSystemTime(deadline - 1000);
    const el = mount('data-after="hide"');
    vi.advanceTimersByTime(1000 + 220);
    expect(el.hidden).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('several dates: moves on by itself, across the clock change, and ends after the last', () => {
    // 12 March is winter time (15:00 UTC), 2 April is summer time (14:00 UTC).
    const el = mount('data-after="message"', [
      ['2027-03-12 10:00', 'Fri 12 Mar', '10:00 am'],
      ['2027-04-02 10:00', 'Fri 2 Apr', '10:00 am'],
    ]);
    el.remove();
    vi.setSystemTime(Date.UTC(2027, 2, 12, 14, 59, 59));
    document.body.append(el);
    const message = () => el.querySelector('[data-message]')?.textContent;
    expect(message()).toBe('Before Fri 12 Mar');
    vi.advanceTimersByTime(1000);
    expect(message()).toBe('Before Fri 2 Apr');
    expect(value(el)?.textContent).toBe('20d 23h 0m'); // one hour short: clocks went forward
    expect(value(el)?.getAttribute('aria-label')).toContain('Apr 2');
    vi.setSystemTime(Date.UTC(2027, 3, 2, 13, 59, 59));
    document.dispatchEvent(new Event('visibilitychange'));
    expect(message()).toBe('Before Fri 2 Apr');
    vi.advanceTimersByTime(1000);
    expect(message()).toBe('After');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('nextDate skips what has passed, to the second', () => {
    const at = (/** @type {number} */ utc) => ({ wall: '', day: '', time: '', utc });
    const list = [at(10), at(20)];
    expect(nextDate(list, 9)?.utc).toBe(10);
    expect(nextDate(list, 10)?.utc).toBe(20);
    expect(nextDate(list, 20)).toBeUndefined();
  });

  it('dismiss hides the bar and stores the key', () => {
    vi.setSystemTime(deadline - D);
    const el = mount();
    /** @type {HTMLButtonElement} */ (el.querySelector('[data-dismiss]')).click();
    expect(el.hidden).toBe(true);
    expect(sessionStorage.getItem('k')).toBe('2027-01-08 10:00');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('in the theme editor an expired bar stays, with a note', () => {
    /** @type {any} */ (window).Shopify = { designMode: true };
    vi.setSystemTime(deadline + 1);
    const el = mount('data-after="hide"');
    expect(el.hidden).toBe(false);
    expect(el.querySelector('[data-warning]')?.textContent).toBe('over');
  });

  it('a wrong override zone falls back to the listed zone, with a note', () => {
    vi.setSystemTime(deadline - 60_000);
    const el = mount('data-zone-override="Mars/Olympus"');
    expect(value(el)?.textContent).toBe('1m');
    expect(el.querySelector('[data-warning]')?.textContent).toBe('zone');
  });
});
