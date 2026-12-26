// The countdown's own time-zone maths, for Node. The module also defines a custom element, which
// Node doesn't know: two stand-ins let it load.
const g = /** @type {any} */ (globalThis);
g.HTMLElement ??= class {};
g.customElements ??= { get: () => true };
export const { zonedWallTimeToUtc } =
  await import('../../pack/assets/sp-announcement-countdown.js');
