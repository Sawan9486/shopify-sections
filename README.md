# Shopify section pack

Six Online Store 2.0 sections you can add to any Shopify theme: a sticky add-to-cart bar, a size guide, a bundle builder, trust badges, an FAQ with structured data and a countdown bar. Liquid and small vanilla JavaScript. No app, no jQuery, no build step.

> **Demo with made-up data.** Witherod Kiln, its products and its people are invented. The demo shop is a Shopify development store: no real orders, test payments only.

**[Docs](https://witherod-section-pack.vercel.app/)** with a recording and every setting of each section · **[How to open the demo shop](https://witherod-section-pack.vercel.app/demo/)**

## The sections

| Section                     | What it does                                                                                                                                                                                                      | Script, gzipped                           |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `sp-sticky-atc`             | A bar at the bottom of product pages that appears after the main Add to cart button scrolls away. It follows the chosen variant and the sold-out state.                                                           | 4.5 KB                                    |
| `sp-size-guide`             | A dialog with a size table from a metaobject, so one table serves many products. Shoppers switch between cm and inches.                                                                                           | 2.2 KB                                    |
| `sp-bundle-builder`         | Shoppers pick N products from a collection and add them in one request. Shopify's own automatic discount does the maths. If a piece sells out meanwhile, it is named and nothing half-finished stays in the cart. | 4.9 KB                                    |
| `sp-trust-badges`           | Two to six short promises, each with an icon.                                                                                                                                                                     | none                                      |
| `sp-faq`                    | Questions on native `<details>`, with FAQPage structured data.                                                                                                                                                    | 0.8 KB, only with the "Expand all" button |
| `sp-announcement-countdown` | A bar that counts down to a real date in the time zone you choose, then hides itself.                                                                                                                             | 3.3 KB                                    |

`pnpm size` measures the scripts and fails above 5,120 bytes gzipped.

## What to expect

- **They look like your theme.** Fonts, colours, buttons and corners come from the theme. Tested in Dawn and in the demo theme in this repository.
- **They load only where they are used**, scripts and styles both.
- **Every text is a setting or a translation key.**
- **Keyboard and screen readers:** focus goes into the dialog and back, status messages are announced, and axe finds no serious or critical issue. What was checked and what is still open: [docs/A11Y_NOTES.md](docs/A11Y_NOTES.md).
- **No layout shift** from any section in the browser tests.

The browser tests run in Chromium. The demo shop was also tried by hand in WebKit, the engine of Safari, at phone and desktop sizes. Not tested yet: a real iPhone, VoiceOver, Firefox.

## Add a section to your theme

Work on a copy of your theme, not on the live one.

```bash
git clone https://github.com/Sawan9486/shopify-sections.git
cd shopify-sections
pnpm install
pnpm install-section size-guide path/to/your-theme --dry-run   # shows what would change
pnpm install-section size-guide path/to/your-theme
```

The names are `sticky-atc`, `size-guide`, `bundle-builder`, `trust-badges`, `faq` and `announcement-countdown`. The command copies the section with its files and adds the texts your theme doesn't have yet. It never changes a text that is already there.

Without a terminal: `pnpm package` writes one zip per section into `release/`. Copy its files into the folders of the same name in **Online Store > Themes > Edit code**, and merge its two locale files into yours.

Two sections need something in the admin first:

- **Size guide:** a `size_guide` metaobject and a product metafield that points to it.
- **Bundle builder:** an automatic discount of the type "Amount off products" for your collection, with a minimum quantity equal to the bundle size. Leave the section's **Discount shown** at 0 until that discount is active, so the page promises nothing the cart won't give.

The steps for each section are in `docs-site/src/content/sections/`, or on the [docs site](https://witherod-section-pack.vercel.app/).

## Work on it

You need Node.js 22.12 or newer, pnpm, and a Shopify development store of your own.

```bash
pnpm install
pnpm themes:fetch      # downloads Dawn into themes/dawn; it isn't part of this repository
pnpm sync witherod     # copies pack/ into the demo theme
pnpm sync dawn
pnpm check && pnpm lint && pnpm test && pnpm size
pnpm docs:build && pnpm docs:check
```

For previews and browser tests, copy `.env.example` to `.env`, set your store's password and theme IDs, and change the store's address in `scripts/lib/env.mjs`. Then:

```bash
pnpm dev:witherod      # demo theme with the sections, http://127.0.0.1:9292
pnpm dev:dawn          # Dawn with the sections, http://127.0.0.1:9293
pnpm e2e
pnpm push:witherod     # pushes to that same theme ID; push:dawn does it for Dawn
```

Use the IDs of unpublished themes. The preview and the push both write into the theme, so they refuse to touch a live one.

The browser tests expect the demo shop's data: import `store-data/products.csv`, create the metaobject and its entries from `store-data/metaobjects.json`, and add the collections and the discount described in [docs/DEMO_DATA.md](docs/DEMO_DATA.md) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

```text
pack/             the six sections; edit them here, never the copies in themes/
themes/witherod/  the demo theme
docs-site/        the documentation site (Astro, static)
store-data/       products, size guides, photos and their credits
scripts/          sync, install, package, checks
tests/            unit tests (Vitest) and browser tests (Playwright)
docs/             architecture, design, demo data, accessibility, licences
```

## Licence

The sections, scripts, tests and docs are [MIT](LICENSE). Not everything here is:

- **The demo theme** in `themes/witherod/` started from Shopify's Skeleton theme and stays under [Shopify's own licence](themes/witherod/LICENSE.md), for themes that work with Shopify.
- **Fonts** (Fraunces, Instrument Sans) are under the SIL Open Font License, **icons** (Lucide) under ISC.
- **Photos** are from Unsplash, listed by file and photographer in [store-data/credits.json](store-data/credits.json).

Details: [docs/LICENCES.md](docs/LICENCES.md).
