# ARCHITECTURE: Shopify section pack

Shopify's own stack: Liquid, Online Store 2.0 JSON templates and section schema, vanilla JS custom elements, Shopify CLI. The docs site is static Astro.

## 1. Overview diagram

```mermaid
flowchart LR
  subgraph Repo["GitHub repo"]
    PACK["pack/<br/>sections, snippets,<br/>assets, locales"]
    WITH["themes/witherod/<br/>demo theme (Skeleton-based)"]
    DAWN["themes/dawn/<br/>fetched, git-ignored"]
    DOCS["docs-site/<br/>Astro static"]
    TESTS["tests/<br/>Vitest + Playwright"]
    SCRIPTS["scripts/<br/>sync, size, install, package"]
  end

  PACK -- "pnpm sync" --> WITH
  PACK -- "pnpm sync" --> DAWN

  subgraph Local["Local machine"]
    DEVS["shopify theme dev<br/>127.0.0.1:9292 (witherod)<br/>127.0.0.1:9293 (dawn)"]
    PW["Playwright"]
  end

  WITH --> DEVS
  DAWN --> DEVS
  PW --> DEVS

  subgraph Shopify["Shopify development store"]
    STORE["Storefront<br/>witherod-kiln-demo.myshopify.com"]
    ADMIN["Admin data<br/>products, collections,<br/>metaobjects, metafields,<br/>automatic discount"]
    AJAX["Cart AJAX API<br/>/cart/add.js, /cart.js,<br/>/cart/change.js,<br/>/products/handle.js,<br/>Section Rendering API"]
  end

  DEVS <--> STORE
  STORE --- ADMIN
  STORE --- AJAX

  subgraph CI["GitHub Actions"]
    TC["shopify theme check<br/>(pack, witherod, dawn)"]
    UNIT["ESLint + tsc --checkJs<br/>+ Vitest"]
    SIZE["JS size budget<br/>5,120 B gz per section"]
  end

  Repo --> CI
  DOCS -- "build" --> HOST["Any static host"]
  SCRIPTS -- "shopify theme push" --> STORE
```

## 2. Stack

| Layer | Choice | Why |
| --- | --- | --- |
| Templates | Liquid, OS 2.0 JSON templates, section schema | The only way to make merchant-editable sections that work in any OS 2.0 theme. |
| Client JS | Vanilla ES2020 custom elements (`<sp-sticky-atc>` etc.), no framework, no build | Smallest possible payload; files in `assets/` are the source a merchant reads. |
| JS types | JSDoc + `tsc --checkJs --noEmit` (`strict`) | Type safety without a build step. |
| CSS | Plain CSS per section, custom properties, `@layer sp` | Low specificity so the theme wins where it should; no utility framework to ship. |
| Test theme 1 | Dawn (latest tag, fetched) | The most common OS 2.0 base, and many themes are forks of it. |
| Test theme 2 / demo | Custom theme from `shopify theme init` (Skeleton theme) | Proves portability to a non-Dawn theme and carries the Witherod art direction. |
| Tooling | Shopify CLI (`shopify theme dev / check / push / package`) | Official; local preview at 127.0.0.1 against the dev store. |
| Package manager | pnpm | One lockfile for the pack and the docs. |
| Unit tests | Vitest + happy-dom | Fast tests for time zone maths, unit conversion, bundle state. |
| E2E tests | Playwright + `@axe-core/playwright` | Real flows against both themes; accessibility and layout-shift checks. |
| Lint | ESLint (flat config) + Prettier + `@shopify/prettier-plugin-liquid` | Consistent Liquid and JS formatting. |
| Docs site | Astro (static output), Markdown content | Zero client JS by default; Markdown pages; fast Lighthouse. Next.js would add a runtime this site doesn't need. |
| Docs hosting | Any static host | The build is plain files. `PUBLIC_DOCS_BASE` lets it run under a sub-path, as on GitHub Pages. |
| CI | GitHub Actions | Static checks on every pull request. |

## 3. Folder structure

```
shopify-sections/
├── README.md
├── LICENSE                       # MIT for our code; the demo theme and Dawn have their own
├── .env.example
├── package.json                  # scripts: sync, dev:*, check, lint, test, size, e2e, package
├── pack/                         # THE PRODUCT: copy these into any theme
│   ├── sections/
│   │   ├── sp-sticky-atc.liquid
│   │   ├── sp-size-guide.liquid
│   │   ├── sp-bundle-builder.liquid
│   │   ├── sp-trust-badges.liquid
│   │   ├── sp-faq.liquid
│   │   └── sp-announcement-countdown.liquid
│   ├── snippets/
│   │   ├── sp-icon.liquid        # 16 inline Lucide SVGs
│   │   ├── sp-faq-jsonld.liquid  # JSON-LD, once per page
│   │   └── sp-countdown-guard.liquid   # inline pre-paint expiry check
│   ├── assets/
│   │   ├── sp-sticky-atc.js / .css
│   │   ├── sp-size-guide.js / .css
│   │   ├── sp-bundle-builder.js / .css
│   │   ├── sp-trust-badges.css   # no JS
│   │   ├── sp-faq.js / .css      # JS only for "expand all"
│   │   └── sp-announcement-countdown.js / .css
│   └── locales/
│       ├── en.default.json             # fixed UI strings under "section_pack"
│       └── en.default.schema.json      # schema labels under "sections.sp_*"
├── themes/
│   ├── witherod/                 # demo theme (committed; sp-* files git-ignored, synced in)
│   │   ├── layout/ templates/ sections/ snippets/ assets/ config/ locales/
│   │   ├── templates/page.styleguide.json
│   │   └── templates/password.json   # has the form for the store password
│   └── dawn/                     # git-ignored; fetched by `pnpm themes:fetch` at DAWN_REF
├── store-data/                   # rebuild the dev store from scratch
│   ├── products.csv              # Shopify product import format
│   ├── metaobjects.json          # size_guide entries
│   └── credits.json              # every photo: file, product, author, source URL, licence
├── scripts/
│   ├── sync.mjs                  # copy pack/* into themes/<name>; --watch
│   ├── fetch-dawn.mjs            # clone Dawn at DAWN_REF into themes/dawn
│   ├── size.mjs                  # gzip each pack/assets/*.js, fail over 5,120 B
│   ├── install-section.mjs       # copy one section + merge locale keys into any theme dir
│   └── package.mjs               # zip each section for GitHub Releases
├── tests/
│   ├── unit/                     # Vitest: countdown, units, bundle state, variant sync
│   └── e2e/                      # Playwright: one spec per section + flows + a11y + CLS
├── docs-site/                    # Astro
│   ├── src/pages/ (index, install, demo, styleguide, 404)
│   ├── src/content/sections/*.md # one page per section
│   └── public/media/             # pictures and short recordings
└── .github/workflows/
    └── ci.yml                    # check, lint, unit, size on push/PR
```

Rule: `pack/` is the single source of truth. Never edit `sp-*` files inside `themes/`; `pnpm sync` overwrites them.

## 4. Component design (JS)

Each section's JS file defines one custom element and nothing global except a `section-pack:*` event name.

| Element | File | Responsibilities | Size, gzipped |
| --- | --- | --- | --- |
| `<sp-sticky-atc>` | sp-sticky-atc.js | Observe main form button, read variant JSON, sync variant both ways, add to cart, refresh sections | 4.5 KB |
| `<sp-size-guide>` | sp-size-guide.js | Open/close `<dialog>`, return focus, unit toggle, convert cells, remember unit | 2.2 KB |
| `<sp-bundle-builder>` | sp-bundle-builder.js | Pick state machine, totals, multi-item add, sold-out recovery, cleanup | 4.9 KB |
| `<sp-faq>` | sp-faq.js | Expand/collapse all (only when enabled) | 0.8 KB |
| `<sp-countdown>` | sp-announcement-countdown.js | Wall-time-in-zone to UTC, tick, visibility pause, expiry swap, dismiss | 3.3 KB |
| Inline guard | snippet | Hide expired bar before paint | under 400 B |

Rules:
- No shared runtime between sections, so any one section can be copied alone. Small helpers (fetch JSON, format money) are duplicated on purpose; each copy stays under 30 lines.
- Loaded with `<script src="{{ 'sp-x.js' | asset_url }}" type="module" defer></script>` inside the section file, so it loads only where the section is used. Module scripts with the same URL execute once even if the section appears twice.
- CSS loaded the same way with `stylesheet_tag` inside the section. Do not use the `{% stylesheet %}` / `{% javascript %}` tags: Shopify bundles those for every section into files that load on every page.
- All URLs from Liquid `routes` (`routes.cart_add_url`, `routes.cart_url`, `routes.cart_change_url`, `routes.root_url`) passed via data attributes, so locale-prefixed URLs (Markets) work.
- DOM built with `textContent` and `<template>` cloning. `innerHTML` only for Section Rendering API responses (same-origin theme HTML).
- Theme editor support: listen for `shopify:section:load`, `shopify:section:unload`, `shopify:block:select` to re-init and to open the dialog / reveal the sticky bar while selected in the editor.
- The size budget is measured on the **unminified** file, gzipped, so it holds whether or not Shopify's CDN minifies assets.

## 5. Data and settings model

### 5.1 Section settings

Every setting has a default. Labels use `t:` keys from `en.default.schema.json`. Merchant-facing copy is a setting (translatable with Shopify's free Translate & Adapt app; not installed in the demo store); fixed UI strings are locale keys (5.4).

**sp-sticky-atc** (`enabled_on: templates: ["product"]`)

| ID | Type | Default | Notes |
| --- | --- | --- | --- |
| `color_scheme` | color_scheme | `scheme-1` | Theme's schemes |
| `show_image` | checkbox | true | Featured image of selected variant, 48px |
| `show_variant_picker` | checkbox | true | Native select; hidden if 1 variant |
| `visibility` | select | `both` | `both`, `mobile`, `desktop` |
| `add_label` | text | "Add to cart" | |
| `sold_out_label` | text | "Sold out" | |
| `after_add` | select | `refresh` | `refresh` (Section Rendering, falls back to redirect if IDs not found), `redirect` |
| `cart_section_ids` | text | `cart-drawer,cart-icon-bubble` | Dawn defaults |
| `main_form_selector` | text | `form[action*="/cart/add"]` | First match in main content |
| `button_class` | text | `button button--primary` | Theme's button classes |

**sp-size-guide** (`enabled_on: templates: ["product"]`)

| ID | Type | Default | Notes |
| --- | --- | --- | --- |
| `metafield_ref` | text | `custom.size_guide` | `namespace.key` of the metaobject reference |
| `highlight_ref` | text | `custom.size_guide_highlight` | Row label to mark "This piece" |
| `trigger_label` | text | "Size guide" | |
| `trigger_style` | select | `link` | `link`, `button`, `none` (the theme has its own `data-size-guide-open` button) |
| `default_unit` | select | `imperial` | `metric`, `imperial` |
| `metric_label` / `imperial_label` | text | "cm" / "in" | |
| `show_image` | checkbox | true | Measuring diagram from metaobject |
| `button_class` | text | `button button--secondary` | Used when style is button |

**sp-bundle-builder**

| ID | Type | Default | Notes |
| --- | --- | --- | --- |
| `heading` | text | "Pick any 3" | |
| `text` | richtext | "Choose any three pieces and add them together." | |
| `collection` | collection | — | Required; editor shows a placeholder message if empty |
| `products_limit` | range 4–24 | 12 | |
| `bundle_size` | range 2–6 | 3 | Must match the discount's minimum quantity |
| `discount_percent` | range 0–50 | 0 | Display only. 0 shows no saving; once the automatic discount is active, the same percentage |
| `allow_duplicates` | checkbox | false | Turns toggles into steppers |
| `show_variant_select` | checkbox | true | |
| `columns_desktop` | range 2–5 | 4 | |
| `columns_mobile` | select 1 / 2 | 2 | Shopify refuses a range with fewer than 3 steps |
| `add_label` | text | "Add bundle to cart" | |
| `image_ratio` | select | `portrait` | `adapt`, `square`, `portrait` (4:5) |
| `after_add` / `cart_section_ids` / `button_class` | as sticky bar | | |
| `color_scheme`, `padding_top`, `padding_bottom` | | `scheme-1`, 48, 48 | step 4 |

**sp-trust-badges**

| ID | Type | Default |
| --- | --- | --- |
| `heading` | text | "" (none) |
| `layout` | select `row` / `grid` | `row` |
| `columns_desktop` | range 2–6 | 4 |
| `icon_size` | range 100–200 (step 25, % of the text size) | 125 |
| `alignment` | select `left` / `center` | `left` |
| `color_scheme`, `padding_top`, `padding_bottom` | | `scheme-1`, 32, 32 |

Block `badge` (max 6): `icon` (select: 16 icons + `none`, default `truck`), `custom_icon` (image_picker), `heading` (text, "Free shipping over $100"), `text` (inline_richtext), `link` (url). Preset: 4 blocks.

**sp-faq**

| ID | Type | Default |
| --- | --- | --- |
| `heading` | text | "Questions" |
| `intro` | richtext | "" |
| `exclusive` | checkbox | true (native `<details name>`) |
| `open_first` | checkbox | false |
| `output_schema` | checkbox | true |
| `show_expand_all` | checkbox | false |
| `heading_size` | select `h2`/`h3` | `h2` |
| `color_scheme`, `padding_top`, `padding_bottom` | | `scheme-1`, 48, 48 |

Block `question` (max 30): `question` (text), `answer` (richtext). Block `group` (max 10): `title` (text); starts a titled group with the anchor `#faq-<title>`. Preset: 3 questions.

**sp-announcement-countdown**

| ID | Type | Default | Notes |
| --- | --- | --- | --- |
| `message` | inline_richtext | "Order by Dec 12 for delivery by Dec 24" | |
| `link` | url | — | |
| `deadline_date` | text | "" | `YYYY-MM-DD`; empty = no countdown, message only |
| `deadline_time` | text | `23:59` | 24h `HH:MM` |
| `time_zone` | select | `America/New_York` | 20 IANA zones (US zones, Toronto, São Paulo, London, Paris, Berlin, Lisbon, Johannesburg, Dubai, Kolkata, Singapore, Tokyo, Sydney, Auckland) |
| `time_zone_override` | text | "" | Any IANA name; wins if valid |
| `countdown_format` | select | `dhm` | `dhm` (2d 4h 12m), `days_text` ("ends in 3 days"), `none` |
| `deadline_dates` | textarea | "" | Several dates, one per line: `YYYY-MM-DD` or `YYYY-MM-DD HH:MM`. The bar shows the next one |
| `dates_setting` | text | "" | ID of a theme setting that holds such a list, so a header line can share it |
| `deadline_label` | text | "Ends" | Word before the deadline ("Ends in 3 days", tooltip). The demo uses "Opens" |
| `seconds_final_hour` | checkbox | false | |
| `after_deadline` | select | `hide` | `hide`, `message` |
| `expired_message` | inline_richtext | "" | |
| `dismissible` | checkbox | false | |
| `color_scheme` | color_scheme | `scheme-2` | |

There is no date picker setting type in theme schema, so date and time are text. JS validates them; in the theme editor (`Shopify.designMode`) an invalid value shows an inline warning in the bar.

Server-side expiry: Liquid cannot resolve IANA offsets, so it skips rendering only when `'now'` is later than the deadline plus 14 hours (passed in every zone). The inline guard handles the exact moment.

### 5.2 Metaobject: `size_guide`

Created in Settings > Custom data > Metaobjects. Storefront access on.

| Field key | Type | Required | Example |
| --- | --- | --- | --- |
| `name` | single_line_text_field | yes | "Mugs and cups" |
| `columns` | list.single_line_text_field | yes | `["Piece", "Capacity", "Height", "Width with handle"]` |
| `column_units` | list.single_line_text_field | yes | `["-", "ml", "cm", "cm"]`; `cm` and `ml` convert; `-` (or empty) is a text column that does not. Use `-` in the admin, which rejects empty list items. |
| `rows` | json | yes | `[["Everyday Mug", 355, 9.5, 11.5], ...]` |
| `notes` | rich_text_field | no | "Handmade: each piece varies by up to 5%." |
| `measuring_image` | file_reference (image) | no | Diagram showing where height/width are measured |

Validation in Liquid: if `columns.size` ≠ `column_units.size`, or rows aren't arrays of that length, the section renders nothing on the storefront and a warning in the editor.

### 5.3 Product metafields

| Namespace.key | Type | Use |
| --- | --- | --- |
| `custom.size_guide` | metaobject_reference → `size_guide` | Which guide to show |
| `custom.size_guide_highlight` | single_line_text_field | Row label to mark "This piece" |
| `custom.capacity_ml` | number_integer | Demo theme spec block |
| `custom.dimensions_cm` | single_line_text_field | Demo theme spec block, e.g. "9.5 h × 8.5 w" |
| `custom.care` | single_line_text_field | "Dishwasher and microwave safe" |
| `custom.bundle_eligible` | boolean | Informational; collection membership is the real rule |

### 5.4 Locale keys (fixed UI strings)

`pack/locales/en.default.json`:

```json
{
  "section_pack": {
    "general": { "close": "Close", "loading": "Adding…", "error": "Something went wrong. Please try again." },
    "sticky_atc": { "added": "Added to cart", "unavailable": "Unavailable" },
    "size_guide": { "units": "Units", "this_piece": "This piece", "no_js_note": "Sizes in cm and ml" },
    "bundle": {
      "count": "{{ picked }} of {{ total }} picked",
      "add": "Add bundle to cart", "remove": "Remove {{ title }}",
      "slot_empty": "Empty slot {{ number }}", "just_sold_out": "{{ title }} just sold out. Pick {{ count }} more.",
      "subtotal": "Subtotal", "saving": "You save (est.)", "total": "Total (est.)", "applied_in_cart": "Discount applied in cart"
    },
    "faq": { "expand_all": "Expand all", "collapse_all": "Collapse all" },
    "trust_badges": { "label": "Good to know" },
    "countdown": { "region": "Announcement", "dismiss": "Dismiss announcement", "units": "d h m s", "editor_date": "…", "editor_zone": "…", "editor_expired": "…" }
  }
}
```

`scripts/install-section.mjs` merges only missing keys into a target theme's locale files.

### 5.5 Store data (admin)

| Object | Details |
| --- | --- |
| Collections | Mugs & cups, Bowls, Plates, Vases, Planters, Pick any 3 (smart: tag `bundle`), Seconds |
| Automatic discount | "Pick any 3, save 15%": Amount off products, 15%, applies to collection "Pick any 3", minimum quantity of items 3, combines with shipping discounts only |
| Pages | Pick any 3 (template `page.bundle`), Studio, FAQ, Styleguide (template `page.styleguide`), Shipping & returns |
| Policies | Refund, shipping, privacy, terms from DEMO_DATA.md |
| Payments | Bogus Gateway (dev store test payments) |

## 6. Routes

**Storefront (demo theme)**

| URL | Template | Sections from the pack |
| --- | --- | --- |
| `/` | index.json | `sp-announcement-countdown`, `sp-trust-badges` |
| `/collections/mugs-and-cups` etc. | collection.json | `sp-announcement-countdown` |
| `/products/everyday-mug` etc. | product.json | `sp-announcement-countdown`, `sp-sticky-atc`, `sp-size-guide`, `sp-trust-badges`, `sp-faq` |
| `/pages/pick-any-3` | page.bundle.json | `sp-announcement-countdown`, `sp-bundle-builder`, `sp-faq` |
| `/pages/studio` | page.studio.json | `sp-announcement-countdown`, `sp-trust-badges` |
| `/pages/faq` | page.faq.json | `sp-announcement-countdown`, `sp-faq` |
| `/pages/styleguide` | page.styleguide.json | all |
| `/cart` | cart.json | `sp-announcement-countdown` |
| `/404` | 404.json | `sp-announcement-countdown` |

**Storefront endpoints used by JS** (all same-origin Shopify AJAX API, via `routes`):

| Endpoint | Used by | Purpose |
| --- | --- | --- |
| `POST /cart/add.js` (`items[]`, `sections`, `sections_url`) | `sp-sticky-atc`, `sp-bundle-builder` | Add lines; get rendered cart sections in the same response |
| `GET /cart.js` | `sp-bundle-builder` | Verify cart after a failed bundle add |
| `POST /cart/change.js` | `sp-bundle-builder` | Remove partial bundle lines |
| `GET /products/{handle}.js` | `sp-bundle-builder` | Re-check availability after a 422 |

**Docs site**

| URL | Page |
| --- | --- |
| `/` | Overview table of six sections |
| `/install` | General install (copy files, merge locales, helper script) |
| `/sections/sticky-add-to-cart` | `sp-sticky-atc` |
| `/sections/size-guide` | `sp-size-guide` (includes metaobject setup) |
| `/sections/bundle-builder` | `sp-bundle-builder` (includes discount setup) |
| `/sections/trust-badges` | `sp-trust-badges` |
| `/sections/faq` | `sp-faq` |
| `/sections/countdown-bar` | `sp-announcement-countdown` |
| `/demo` | How to see the demo store: link, password, Dawn preview, what to look at |
| `/styleguide` | Docs tokens/components |
| `/404` | Not found |

## 7. Environment variables

`.env.example`:

| Variable | Where | Purpose |
| --- | --- | --- |
| `SHOPIFY_STORE` | local, CI | `witherod-kiln-demo.myshopify.com` |
| `SHOPIFY_STOREFRONT_PASSWORD` | local, CI | Password-protected dev store preview (`shopify theme dev --store-password`) |
| `SHOPIFY_CLI_THEME_TOKEN` | where nobody can log in | Theme Access password for the CLI |
| `DAWN_REF` | local, CI | Dawn git tag to fetch, e.g. the latest release at start |
| `WITHEROD_THEME_ID` | local | Unpublished copy of the demo theme, for `pnpm dev:witherod` and `pnpm push:witherod`. Never the live theme |
| `DAWN_THEME_ID` | local | Unpublished Dawn copy with the pack |
| `E2E_BASE_URL_WITHEROD` | local, CI | Default `http://127.0.0.1:9292` |
| `E2E_BASE_URL_DAWN` | local, CI | Default `http://127.0.0.1:9293` |
| `PUBLIC_DEMO_STORE_URL` | docs build | Link shown in docs |
| `PUBLIC_DEMO_STORE_PASSWORD` | docs build | Password shown on `/demo`. Public on purpose; use it nowhere else |
| `PUBLIC_DEMO_VIDEO` | docs build | Path of the self-hosted video on `/demo`, e.g. `/media/demo.mp4` |
| `PUBLIC_DAWN_PREVIEW_URL` | docs build | "Dawn + section pack" preview link shown on `/demo` |
| `PUBLIC_DOCS_SITE` / `PUBLIC_DOCS_BASE` | docs build | Default `https://witherod-section-pack.vercel.app` and `/`. For GitHub Pages: `https://<username>.github.io` and `/shopify-sections` |

## 8. Security

- No secrets in theme files or assets; theme files are public by nature.
- All Liquid output escaped: `| escape` for attributes, `| json` for data attributes and JSON-LD (prevents `</script>` breakouts), `strip_html` before JSON-LD answers.
- JS builds DOM with `textContent`; only same-origin Section Rendering HTML uses `innerHTML`.
- No inline event handlers. One small inline guard script (no user data inside except the escaped deadline values via `| json`).
- `localStorage` / `sessionStorage` wrapped in try/catch; store only unit preference and dismissal flags.
- External links `rel="noopener"`.
- The docs site sends its security headers from `vercel.json`. Its Content-Security-Policy allows files from the site itself and nothing inline, so scripts and styles stay in files; `pnpm docs:check` refuses inline code.
- The store password and any CLI token live in `.env` only; they are never printed in test logs or screenshots.
- Nothing ships to the storefront from npm.
- Demo store uses Bogus Gateway only; labelled "Demo store: no real orders".

## 9. Testing strategy

| Layer | Tool | What | When |
| --- | --- | --- | --- |
| Static | `shopify theme check --fail-level error` | Pack alone, witherod with pack synced, dawn with pack synced | Every push/PR (ci.yml) |
| Static | ESLint, Prettier (Liquid plugin), `tsc --checkJs` | JS and Liquid formatting, types | Every push/PR |
| Budget | `scripts/size.mjs` | Each `sp-*.js` gzipped ≤ 5,120 B; prints a table | Every push/PR |
| Unit | Vitest + happy-dom | Countdown wall-time→UTC (incl. DST start/end in New York, a zone ahead of UTC, invalid input), unit conversion and rounding, bundle state machine (pick, remove, limit, duplicates, sold-out recovery), sticky bar variant sync | Every push/PR |
| E2E | Playwright, two projects: `witherod` (9292), `dawn` (9293) | The main flows of a shopper, per-section specs | By hand, against a development store |
| A11y | `@axe-core/playwright` | No serious/critical violations on product, bundle, FAQ, home | With e2e |
| CLS | Playwright + `PerformanceObserver('layout-shift')` | Sum of shifts with section on is 0.00 | With e2e |
| Loading | Playwright network listener | `sp-bundle-builder.js` not requested on product pages, etc. | With e2e |
| Time | Playwright `page.clock` | Countdown before, at and after deadline; expired bar never visible on load | With e2e |
| Lighthouse | Lighthouse CLI against local preview (product page with and without sections) and the built docs | Scores, weight and layout shift | Before a release |
| Manual | Theme editor | Add/remove each section, edit every setting, block select behaviour | After a change to a section |

E2E runs against the **local** `shopify theme dev` preview (localhost), which proxies the dev store. Test cart state is cleared before each test with `POST /cart/clear.js`.

## 10. Deployment

| Target | How |
| --- | --- |
| Demo theme | `pnpm push:witherod` writes to an unpublished copy (`WITHEROD_THEME_ID`) and refuses the live theme. Publishing is done by hand in the admin |
| Dawn + pack | `pnpm sync dawn && shopify theme push --path themes/dawn --unpublished` named "Dawn + section pack"; share its preview link (`?preview_theme_id=`) in the docs |
| Docs | `pnpm docs:build` writes static files to `docs-site/dist`, for any static host |
| Releases | `pnpm package` zips each section (section + snippets + assets + locale fragment) and a full-pack zip; attached to a GitHub Release `v1.0.0` |

A development store always keeps a password page in front of its storefront.

## 11. Scaling notes

- **More sections:** the pattern (one section file, one element, one CSS, locale fragment, docs page, spec) scales linearly. Add the size budget entry and a Playwright project spec for each.
- **Theme blocks:** themes moving to theme blocks (`blocks/` folder) can host the FAQ and trust badges as blocks inside other sections. Keep the Liquid for each item in a snippet so both versions share it.
- **App distribution:** to install once across many themes, repackage as a theme app extension (app blocks + app embed for the countdown bar). Needs an app and hosting; out of scope for v1.
- **Smarter bundles:** rules like "cheapest item free" or tiered discounts need Shopify Functions (discount function) instead of a native automatic discount.
- **Markets / multi-currency:** prices come from Liquid in presentment currency, AJAX calls use `routes`, and totals use `Intl.NumberFormat` with `cart.currency.iso_code`, so Markets work without changes. Test with a second market before claiming it.
- **Large collections:** the builder renders up to 24 products in Liquid. Beyond that, paginate with the Section Rendering API or switch to the Storefront API.
