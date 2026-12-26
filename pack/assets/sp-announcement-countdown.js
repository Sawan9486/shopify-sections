// <sp-countdown>: counts down to the next of the merchant's dates. When one passes, the bar moves
// on to the next; after the last it closes or swaps its message.
// A date is a wall-clock time in an IANA zone; every shopper gets the same moment.

const MINUTE = 60000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * @param {string | undefined} zone
 * @returns {zone is string}
 */
export function isValidZone(zone) {
  if (!zone) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/**
 * How far a zone's wall clock is ahead of UTC at a given moment, in ms.
 * @param {number} utc
 * @param {string} zone
 */
function offsetAt(utc, zone) {
  /** @type {Record<string, number>} */
  const p = {};
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(utc);
  for (const { type, value } of parts) p[type] = Number(value);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - utc;
}

/**
 * The UTC time (ms) at which clocks in `zone` show `date` `time`, or null for bad input.
 * When clocks go back and the time happens twice, the first one counts. When clocks go forward
 * and it never happens, it moves on by the skipped hour (02:30 becomes 03:30).
 * @param {string} date YYYY-MM-DD
 * @param {string} time HH:MM, 24h
 * @param {string} zone IANA name
 * @returns {number | null}
 */
export function zonedWallTimeToUtc(date, time, zone) {
  const d = /^(\d{4})-(\d\d)-(\d\d)$/.exec(date);
  const t = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!d || !t || !isValidZone(zone)) return null;
  const wall = Date.UTC(+d[1], +d[2] - 1, +d[3], +t[1], +t[2]);
  // 2027-02-30 would roll over to March: reject it.
  if (new Date(wall).toISOString().slice(0, 10) !== date) return null;
  // The offsets a day either side cover any clock change near the deadline.
  const before = wall - offsetAt(wall - DAY, zone);
  const after = wall - offsetAt(wall + DAY, zone);
  if (before + offsetAt(before, zone) === wall) return before;
  return after + offsetAt(after, zone) === wall ? after : before;
}

/**
 * The time left as text. Never says more time is left than there is, except that a started
 * minute counts as one, so the bar doesn't sit at "0m".
 * @param {number} ms
 * @param {string} format 'dhm' ("2d 4h 12m") or 'days_text' ("in 3 days")
 * @param {{ units?: string[], seconds?: boolean, lang?: string }} [options]
 */
export function formatRemaining(ms, format, options = {}) {
  const { units = ['d', 'h', 'm', 's'], seconds = false, lang = 'en' } = options;
  const left = Math.max(0, ms);
  if (seconds && left < HOUR) {
    const s = Math.ceil(left / 1000);
    return `${Math.floor(s / 60)}${units[2]} ${s % 60}${units[3]}`;
  }
  const minutes = Math.ceil(left / MINUTE);
  const h = Math.floor(minutes / 60);
  const days = Math.floor(h / 24);
  if (format === 'days_text') {
    const text = new Intl.RelativeTimeFormat(lang, { numeric: 'always' });
    if (days) return text.format(days, 'day');
    return h ? text.format(h, 'hour') : text.format(minutes, 'minute');
  }
  const parts = [`${minutes % 60}${units[2]}`];
  if (h) parts.unshift(`${h % 24}${units[1]}`);
  if (days) parts.unshift(`${days}${units[0]}`);
  return parts.join(' ');
}

/**
 * @typedef {{ wall: string, day: string, time: string, utc: number }} CountdownDate
 */

/**
 * The first date still to come. Dates are in order.
 * @param {CountdownDate[]} dates
 * @param {number} now
 */
export function nextDate(dates, now) {
  return dates.find((date) => date.utc > now);
}

class SpCountdown extends HTMLElement {
  connectedCallback() {
    this.querySelector('[data-dismiss]')?.addEventListener('click', () => this.dismiss());
    const { dates, zone = '', zoneOverride } = this.dataset;
    if (!dates) return;
    if (zoneOverride && !isValidZone(zoneOverride)) this.warn('zoneText');
    const used = isValidZone(zoneOverride) ? zoneOverride : zone;
    /** @type {CountdownDate[]} */
    this.dates = [];
    for (const [wall, day, time] of JSON.parse(dates)) {
      const utc = zonedWallTimeToUtc(wall.slice(0, 10), wall.slice(11), used);
      if (utc !== null) this.dates.push({ wall, day, time, utc });
    }
    if (!this.dates.length || this.hidden) return;

    this.value = /** @type {HTMLTimeElement | null} */ (this.querySelector('[data-value]'));
    this.locale = document.documentElement.lang || 'en';
    this.onVisible = () => (document.hidden ? clearTimeout(this.timer) : this.tick());
    document.addEventListener('visibilitychange', this.onVisible);
    this.tick();
  }

  disconnectedCallback() {
    this.stop();
  }

  stop() {
    clearTimeout(this.timer);
    if (this.onVisible) document.removeEventListener('visibilitychange', this.onVisible);
  }

  /**
   * Point the message, tooltip and accessible name at a date.
   * @param {CountdownDate} date
   */
  show(date) {
    this.date = date;
    this.querySelectorAll('[data-when]').forEach((el) => {
      const slot = /** @type {HTMLElement} */ (el);
      slot.textContent = slot.dataset.when === '1' ? date.day : date.time;
    });
    if (this.value) this.describe(this.value, date.utc);
  }

  /**
   * The full deadline in the shopper's own time, as tooltip and accessible name.
   * @param {HTMLTimeElement} el
   * @param {number} deadline
   */
  describe(el, deadline) {
    const local = new Intl.DateTimeFormat(this.locale, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
    }).format(deadline);
    const text = `${this.dataset.label ?? ''} ${local}`.trim();
    el.dateTime = new Date(deadline).toISOString();
    el.title = text;
    el.setAttribute('aria-label', text);
  }

  tick() {
    clearTimeout(this.timer);
    const next = nextDate(this.dates ?? [], Date.now());
    if (!next) {
      this.expire();
      return;
    }
    if (next !== this.date) this.show(next);
    const left = next.utc - Date.now();
    const { format = 'dhm', label = '', units = '' } = this.dataset;
    const seconds = 'seconds' in this.dataset && format !== 'none';
    if (this.value) {
      const text = formatRemaining(left, format, {
        units: units ? units.split(' ') : undefined,
        seconds,
        lang: this.locale,
      });
      this.value.textContent = format === 'days_text' ? `${label} ${text}` : text;
    }
    // Wake when the text changes: on the minute, or on the second in the final hour.
    const step = seconds && left <= HOUR ? 1000 : MINUTE;
    this.timer = window.setTimeout(() => this.tick(), left % step || step);
  }

  expire() {
    this.stop();
    if (/** @type {any} */ (window).Shopify?.designMode) {
      this.warn('expiredText');
      return;
    }
    const next = /** @type {HTMLTemplateElement | null} */ (this.querySelector('[data-expired]'));
    const message = this.querySelector('[data-message]');
    if (this.dataset.after === 'message' && next && message) {
      // A message with its own links takes the place of the bar's link: links can't nest.
      const content = document.importNode(next.content, true);
      if (content.querySelector('a')) message.replaceWith(content);
      else message.replaceChildren(content);
      this.querySelector('[data-timer]')?.remove();
      this.querySelector('.sp-countdown__body--timed')?.classList.remove(
        'sp-countdown__body--timed',
      );
    } else {
      this.close();
    }
  }

  /** Close the bar over 200 ms (at once with reduced motion), then hide it. */
  close() {
    this.style.height = `${this.offsetHeight}px`;
    void this.offsetHeight;
    this.classList.add('sp-countdown--closing');
    this.style.height = '';
    window.setTimeout(() => (this.hidden = true), 220);
  }

  dismiss() {
    try {
      // Kept for the date on show, so the bar is back for the next one ("~": no date at all).
      sessionStorage.setItem(this.dataset.key ?? '', this.date?.wall ?? '~');
    } catch {
      // Storage is blocked: the bar still closes, it just comes back on the next page.
    }
    this.stop();
    this.hidden = true;
  }

  /**
   * Theme editor only: the warning paragraph exists nowhere else.
   * @param {'zoneText' | 'expiredText'} text
   */
  warn(text) {
    const el = /** @type {HTMLElement | null} */ (this.querySelector('[data-warning]'));
    if (!el) return;
    el.textContent = el.dataset[text] ?? '';
    el.hidden = false;
  }
}

if (!customElements.get('sp-countdown')) customElements.define('sp-countdown', SpCountdown);
