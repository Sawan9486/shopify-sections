# Accessibility notes

What was checked, how, and what is still open. Last pass: 26 Dec 2026. The tests run in Chromium; the shop was also tried by hand in WebKit, the engine of Safari, at phone and desktop sizes.

## Checked by tests

| What | Where |
| --- | --- |
| axe, no serious or critical issue: every demo page, all six sections in both themes, the size guide open, the bar showing, the bundle empty and with picks | `pages`, `pack-content`, `pack-product`, `pack-bundle` specs |
| Keyboard only, in both themes: size guide (open, switch units, close), bar (choose a glaze, add), bundle (fill, take one out, fill again), FAQ, dismissing the countdown bar. Each stop is on screen and shows its focus | `a11y-flows.spec.js` |
| 200% zoom of a 1280 px window (640 px layout): nothing scrolls sideways, no text in our sections is cut off | `a11y-flows.spec.js` |
| Focus never ends up under the sticky bar | `pack-product.spec.js` |
| 44 px touch targets in the sections | all pack specs |
| Reduced motion | `visual`, `pack-content`, `pack-product` specs |
| Heading levels never skip | `pages.spec.js` |

## Found and fixed in this pass

- The bundle builder started its product names at `h3` under the page's `h1`. They now take the level that follows.
- The buttons "Add to bundle" had a spoken name that left out those words. Now: "Add to bundle: Everyday Mug".
- Three small labels were set in capitals. They are in sentence case now (a design rule, and easier to read).

## Known and accepted

| What | Why |
| --- | --- |
| The glaze picker in the sticky bar and the bundle is a plain `<select>` with no colour swatches | Native selects are the most reliable control on phones and with screen readers. The swatches are on the product page |
| The exact deadline in the shopper's own time is a tooltip and a spoken name | On a touch screen only the message and the countdown show. The message names the time zone |
| The trust badges row is a keyboard stop even when it doesn't scroll | Without JavaScript the section can't know whether it scrolls |

## Open

- **VoiceOver on macOS Safari**: size guide (title read on opening, units, table headings), bundle tray ("2 of 3 picked" read out after each pick), sticky bar (a refusal is read out).
- A real iPhone, and Firefox. WebKit was only tried by hand on a Mac, not with the browser tests.
