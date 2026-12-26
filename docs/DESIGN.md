# DESIGN: Shopify section pack + Witherod Kiln demo store

This project has **three design surfaces**, and they follow different rules:

| Surface | Rule |
| --- | --- |
| **The six sections** (the product) | Look native to whatever theme they're in. They bring layout and behaviour, not a brand. They inherit fonts, colours, button styles and radius from the theme. |
| **The demo theme** (Witherod Kiln storefront) | Full art direction below. This is what the screenshots show. |
| **The docs site** | Same family as the demo theme, but quieter and denser: it's a manual, not a shop. |

---

## 1. The sections: native-first rules

The sections ship with almost no visual opinion. A shop running Dawn, Impulse or a custom theme must not be able to tell the section came from somewhere else.

1. **Fonts:** never set `font-family`. Headings inside sections use the theme's heading class if one is known (`h2`, `.h2` in Dawn) and inherit otherwise.
2. **Colour:** every section has a `color_scheme` setting. CSS uses the theme's variables when present, with neutral fallbacks:
   ```css
   .sp-sticky-atc {
     --sp-bg: rgb(var(--color-background, 255 255 255));
     --sp-fg: rgb(var(--color-foreground, 18 18 18));
   }
   ```
   Dawn stores colours as RGB triplets; the demo theme exposes the same variable names so one stylesheet works in both.
3. **Buttons:** reuse the theme's button classes (`button`, `button--primary` in Dawn) via a setting `button_class` with a Dawn default. Fallback styles only apply if the class produces no styles (checked once in JS in design mode; logged, not auto-fixed).
4. **Radius, borders, shadows:** read `--buttons-radius`, `--inputs-radius`, `--popup-corner-radius`, `--popup-shadow-*` if present; fall back to 4px radius and one shadow.
5. **Spacing:** sections expose `padding_top` / `padding_bottom` range settings (0–80px, step 4) like Dawn's own sections.
6. **Icons:** Lucide, stroke 1.5, `currentColor`, sized in `em`. The only visual asset the pack brings.
7. **Motion:** 150–250ms, ease-out, all wrapped in `@media (prefers-reduced-motion: no-preference)`.
8. **Test for nativeness:** screenshot each section in Dawn next to a Dawn-native section (e.g. the sticky bar next to Dawn's product form). If fonts, button style or colour differ, it fails.

Everything below (sections 2–12) is the **demo theme and docs** art direction.

---

## 2. Mood

Handmade, earthy, product-first. A working pottery studio, not a lifestyle brand.

- Clay dust on a wooden wedging table. Glaze buckets with tape labels. Test tiles hanging on a nail.
- Warm, slightly matte, unhurried. Plenty of room around each pot, but real information close by: sizes, glaze names, cone numbers, care.
- Confident and plain-spoken, like the potter writing the price tag by hand. No whimsy, no fake rustic.
- The product photos do the selling. The UI stays out of the way and gets precise when it matters (sizes, prices, dates).

Words: matte, fired, speckled, honest, measured, warm, tactile.
Not: cute, boho, luxe, minimalist-white, Scandinavian-grey, farmhouse.

## 3. References (described, never copied)

| Reference | What to take |
| --- | --- |
| Glaze **test tiles**: small fired rectangles with a hole at the top, labelled by hand with glaze name and cone | The variant swatch and the glaze filter. Small rectangles (not circles), hole detail, label under each. |
| A potter's **firing log**: ruled sheet with date, cone, kiln position, notes | The size guide table in the demo theme, the "Next kiln opening" line, and the studio page timeline. Ruled lines, tabular numbers, handwritten-feeling header row set in the display serif italic. |
| **Craft-fair price tags**: kraft card, string hole, stamped price | Product card price treatment and the bundle summary "tag". |
| **Mid-century studio pottery exhibition catalogues**: one object per page, generous margin, a small caption with dimensions | Product page layout: big photo, caption-style spec block. |
| **Maker's chop marks**: small stamped seal on the foot of each pot | The logo: a simple stamp mark (a "W" inside a rounded square, like a seal pressed into clay). Used small, like a real chop mark. |
| **Hand-lettered studio chalkboard** with opening hours | The "Visit the studio" block: hours set as a simple two-column list, no script font. |

## 4. Palette (tokens)

Contrast ratios computed against `--paper` unless stated. All pass WCAG AA for their use.

| Token | Hex | Use | Contrast |
| --- | --- | --- | --- |
| `--paper` | `#F5EFE6` | Page background (unglazed porcelain) | — |
| `--paper-raised` | `#FBF8F3` | Cards, dialog, sticky bar background | — |
| `--bisque` | `#EADFD0` | Alternate section band, table header row | — |
| `--oat` | `#D8C9B2` | Image placeholders, skeletons, kraft tag | ink on oat 9.6:1 |
| `--ink` | `#2B221D` | Body text, headings (iron oxide, not black) | 13.6:1 |
| `--ink-soft` | `#5E5048` | Secondary text, captions, meta | 6.8:1 (5.9:1 on bisque) |
| `--line` | `#CDBBA5` | Decorative rules, table row lines | decorative only |
| `--line-strong` | `#9B8672` | Input borders, swatch outlines (non-text, needs 3:1) | 3.0:1 |
| `--brick` (primary) | `#9C4426` | Primary buttons, links, active swatch ring | paper on brick 5.6:1 |
| `--brick-press` | `#7E351C` | Button hover/pressed | paper on it 7.6:1 |
| `--celadon` (accent, sparingly) | `#A9C1AE` | "In the next kiln" tag, selected bundle slot fill, one band on the studio page | ink on celadon 8.1:1 |
| `--rutile` | `#2F5866` | Announcement bar background, docs code highlight | paper on rutile 6.8:1 |
| `--success` | `#3D6647` | "Added to cart", in stock | 5.8:1 |
| `--warning` | `#8A5A12` | "Only a few left", deadline in final hour | 5.2:1 |
| `--error` | `#A3382A` | Form errors, "Just sold out" | 5.8:1 |
| `--focus` | `#2B221D` | 2px focus outline + 2px `--paper` offset | 13.6:1 |

**Glaze swatch tokens** (product data, used only on test-tile swatches and filters, never as UI colours):

| Token | Hex | Glaze |
| --- | --- | --- |
| `--glaze-shino` | `#EDE4D6` | Shino White |
| `--glaze-oat` | `#D3C2A4` | Speckled Oat |
| `--glaze-celadon` | `#9DB8A5` | Creek Celadon |
| `--glaze-rutile` | `#3F6B7A` | Rutile Blue |
| `--glaze-ash` | `#7A8460` | Ash Green |
| `--glaze-iron` | `#8E3B22` | Iron Red |
| `--glaze-tenmoku` | `#3B2418` | Tenmoku |

Rules: no gradients anywhere. No pure `#000` or `#FFF`. Brick appears on at most one button per screen region. Celadon appears at most once per screen.

Theme mapping: the demo theme writes these to Dawn-compatible variable names in `layout/theme.liquid` (`--color-background: 245 239 230;` etc.) so the sections read them exactly as they would in Dawn.

## 5. Typography

| Role | Font | Source | Weights / styles |
| --- | --- | --- | --- |
| Display | **Fraunces** (variable: `opsz`, `SOFT`, `WONK`) | Google Fonts, OFL | 300, 400, 500; italic 400. Set `SOFT` 100 (rounded, clay-soft terminals), `WONK` 0, `opsz` auto. |
| Text | **Instrument Sans** (variable) | Google Fonts, OFL | 400, 500, 600 |

Self-hosted as subset (Latin) WOFF2 in the theme's `assets/`, two files preloaded (Fraunces roman, Instrument Sans roman). Fraunces italic loads on demand. `font-display: swap` with size-adjusted fallback (`Georgia` for display, `Arial` for text, using `size-adjust` / `ascent-override` values generated by Fontaine or Capsize) so swap causes no layout shift. The demo theme does not use `font_picker`, because neither font's availability in Shopify's font library is guaranteed; check the library when building, and if both are there, expose them through `font_picker` instead.

Both are under the OFL. Fraunces is popular on "tasteful" templates. We use it soft, light to medium weight, never heavy black, and never in all caps.

**Type scale (px, mobile → desktop):**

| Step | Token | Mobile | Desktop | Font / use |
| --- | --- | --- | --- | --- |
| -1 | `--text-xs` | 13 | 13 | Instrument 500: test-tile labels, cone numbers, legal |
| 0 | `--text-sm` | 15 | 15 | Instrument 400: captions, meta, table cells |
| 1 | `--text-base` | 17 | 17 | Instrument 400: body, 1.55 line height |
| 2 | `--text-md` | 19 | 21 | Instrument 500: product titles in cards, lead text |
| 3 | `--text-lg` | 24 | 28 | Fraunces 400: section headings |
| 4 | `--text-xl` | 30 | 40 | Fraunces 400: page titles, product title |
| 5 | `--text-2xl` | 38 | 60 | Fraunces 300: home hero line, set large and quiet |
| 6 | `--text-3xl` | 48 | 88 | Fraunces 300 italic: one use only, the studio page pull-quote |

Rules: headings 1.1–1.2 line height; body max width 66ch; `font-variant-numeric: tabular-nums` on prices, size tables, countdown, bundle totals; old-style numerals (`onum`) allowed in Fraunces body quotes only. Small caps / tracked uppercase only on test-tile labels (13px, +0.06em).

## 6. Spacing, radius, shadow

**Spacing (4px base):** `--space-1` 4, `--space-2` 8, `--space-3` 12, `--space-4` 16, `--space-5` 24, `--space-6` 32, `--space-7` 48, `--space-8` 64, `--space-9` 96, `--space-10` 128. Section vertical padding varies by section (48 / 64 / 96 / 128): no two consecutive sections share the same padding.

**Grid:** 12 columns desktop (1280 content, 24px gutters), 8 columns tablet, 4 columns mobile with 16px side margins.

**Radius:** `--radius-0` 0 (photos, bands), `--radius-1` 2px (buttons, inputs, swatches), `--radius-2` 6px (dialog, sticky bar top corners, cards). Nothing above 6px. No pill shapes. The test-tile swatch hole is a circle; that's the only round thing.

**Shadow (two levels only):**
- `--shadow-1`: `0 -1px 0 rgb(43 34 29 / 0.08), 0 -8px 24px rgb(43 34 29 / 0.06)`: sticky bar (casts upward).
- `--shadow-2`: `0 24px 64px rgb(43 34 29 / 0.18)`: dialog only.

Everything else separates with `--line` rules or background bands, not shadow.

**Texture:** one 128×128 PNG grain tile (under 4 KB, 4% opacity), like speckled stoneware, on `--paper` bands only. Not on photos, not on buttons. Off if it costs more than 1 Lighthouse point.

## 7. Component inventory (demo theme + docs)

| Component | Variants | States |
| --- | --- | --- |
| Button | primary (brick fill, paper text), secondary (ink 1px outline), text link button | default, hover (brick-press), pressed (inset 1px, no scale), focus (2px ink outline, 2px offset), disabled (oat fill, ink-soft text), loading (label replaced by "Adding…" with a 3-dot static ellipsis, width locked) |
| Link | inline (brick, underline 1px, offset 3px), nav (ink, underline on hover) | hover, focus, visited (same as default) |
| Input / select | text, quantity stepper, native select | default (line-strong border), hover (ink border), focus (ink 2px), error (error border + message below, icon `circle-alert`), disabled |
| Test-tile swatch | glaze swatch (product variant), filter chip | default, hover (lift 1px border darken), selected (2px brick ring + label weight 600), sold out (diagonal line across, label "sold out", still focusable, `aria-disabled`), focus |
| Product card | standard, bundle-pick | default, hover (second image crossfade 200ms), sold out (image 60% opacity + "Sold out" tag), loading (oat skeleton in 4:5) |
| Price | regular, sale (compare-at struck through in ink-soft), bundle estimate | — |
| Kraft tag | price tag style for bundle summary and "next kiln" note | — |
| Badge / tag | "In the next kiln" (celadon), "Seconds" (oat), "Sold out" (ink outline) | — |
| Dialog | size guide, generic | opening, open, closing; backdrop `rgb(43 34 29 / 0.5)` |
| Table | firing-log style (ruled rows, bisque header), dense | default, sticky first column on scroll, empty ("No size guide for this piece yet") |
| Accordion | FAQ | closed, open, focus, hover |
| Sticky bar | with picker, without picker | hidden, shown, loading, added, sold out, error |
| Bundle tray | 3 slots | empty slot (dashed line-strong outline, "1"), filled (photo + name + remove), complete (celadon fill on tray header, primary button enabled), error ("Just sold out") |
| Announcement bar | message only, countdown | default, final hour (warning text), expired (alternate message), dismissed |
| Toast / inline status | success, error | appears in `aria-live` region; no auto-dismiss under 5s |
| Header | desktop, mobile (menu dialog) | default, scrolled (adds line), menu open |
| Footer | — | — |
| Empty state | empty cart, empty collection, no search results | with a specific next step ("The next kiln opens Fri 8 Jan. See what's in stock now.") |
| 404 | — | — |

## 8. Page-by-page layout notes (demo theme)

Each page has a different structure. No page opens with a centered headline + two buttons.

**Home**
1. Announcement bar in rutile: holiday shipping cut-off countdown.
2. Header: chop-mark logo left, nav centre-left, "Next kiln opening: Fri 8 Jan" (theme setting) in `--text-xs` right, cart.
3. Hero: asymmetric split. Left 5 columns: one sentence in `--text-2xl` Fraunces 300 ("Mugs, bowls and planters, thrown and glazed by two people in West Asheville."), a single primary button "Shop what's in stock". Right 7 columns, bleeding to the viewport edge: one large 4:5 photo of a stack of bowls on a wedging table. Breaks the grid.
4. "From the last kiln": a horizontal row of 4 product cards, left-aligned, the row overflows on mobile with scroll snap.
5. Glaze wall: the seven glazes as test tiles in a ruled row, each linking to a filtered collection. Dense, small, specific.
6. Trust badges as an inline row on a bisque band, four items, left-aligned text, no boxes.
7. Bundle teaser: full-bleed photo of three mugs, text panel overlapping the photo edge: "Pick any 3, save 15%".
8. Studio note: a 2-column text block with a small portrait-free photo of hands at the wheel (no faces needed), studio hours as a two-column list.
9. Footer.

**Collection (e.g. Mugs & cups)**
- Title + one-line description left; a filter row of glaze test tiles and a "Size" filter (capacity ranges) under it.
- Grid: 3 columns desktop, 2 mobile, but the 4th card on desktop spans 2 columns with a "how we glaze" photo note. One break per page.
- Sold-out products stay visible, at the end, with the tag.

**Product**
- Exhibition-catalogue layout: gallery 7 columns (main image 4:5, thumbnails below on desktop, swipe on mobile); details 5 columns, sticky on desktop.
- Details order: title (`--text-xl`), price (tabular), glaze test-tile swatches with names, quantity, Add to cart, "Size guide" trigger as a text button with a ruler icon right under the swatches, a "caption block" of specs (capacity, height, diameter, weight, dishwasher/microwave) in a ruled two-column list.
- Below: "How it's made" short paragraph + one process photo; trust badges as a 2-column grid; FAQ for care questions.
- Sticky add-to-cart appears on scroll.

**Pick any 3 (bundle page)**
- Header area: kraft-tag style card on the left with the rule in plain words ("Choose any three from this shelf. The 15% comes off in your cart."), photo of a kiln shelf on the right.
- Builder: product grid 4 columns desktop (2 mobile) on the left 8 columns; the tray on the right 4 columns, sticky. On mobile the tray becomes a bottom drawer showing "2 of 3" collapsed, expanding on tap.
- Below the builder: a short "What if something sells out?" paragraph that mirrors the builder's rules.

**Studio (about + visit)**
- A long-form editorial page: firing-log style timeline of the studio (2019 first kiln, 2021 moved to the West Asheville shed, 2024 gas kiln), one full-bleed photo, the single `--text-3xl` italic pull-quote, hours + address + parking note, and room for an optional static map image (credited; no map iframe, no script). Tint it toward the palette with a `--paper` overlay at 20% so it sits on the page.

**FAQ**
- Two columns on desktop: left 4 columns has category links (Care, Shipping, Breakage, Wholesale, Visiting), right 8 columns the accordion grouped by category. Mobile: categories become a horizontal scroller.

**Cart**
- Dense list, firing-log table style on desktop: item, glaze, qty, price. On phones each line is stacked: photo, name, option and discount, with quantity, Remove and price below. It stays a table for screen readers. Bundle lines grouped under a "Pick any 3" label using the `_bundle_id` property. Discount line shown. Empty state with "next kiln" note.

**404**
- "That page cracked in the kiln." One sentence, one photo of a cracked bowl (seconds shelf), search field, link to shop. Same header/footer.

**Password page**
- Not a centered card. A split like the hero: left 5 columns on `--paper` with the chop mark, the heading in Fraunces 300 `--text-xl`, the line with the password set in Instrument Sans 600 inside a kraft tag (oat fill, `--radius-1`, tabular figures), the password field and a primary "Come in" button. Right 7 columns: one photo of a shelf of pots, bleeding to the edge.
- Mobile: photo becomes a thin 16:5 strip above the form. No announcement bar, no nav.

**Styleguide** (`/pages/styleguide`): see section 12.

**Docs site pages**
- **Docs home:** left-aligned title "Six sections for Online Store 2.0 themes", a dense table of the six sections (name, what it does, JS size gz, works in Dawn: yes, docs link). One product photo strip at the top, thin, 16:3. No hero.
- **Section page:** two-column on desktop: left 3 columns a sticky list of the six sections; right 9 columns: what it does, screenshot (Dawn and demo theme side by side), GIF, settings table (dense, monospace setting IDs), install steps as a numbered list with copyable code blocks, notes/edge cases.
- **Docs `/demo` page:** same left nav. Main column: title, one lead sentence, then a firing-log style ruled table with two rows (Store, Dawn preview), columns "Where", "Password", "Open". The password cell uses the kraft tag with a "Copy" text button (`copy` icon). Below, the video at 16:10 with a poster frame and native controls (no third-party player), then "Where to look" as a dense list of routes with the sections each one shows. No hero, no cards.
- **Docs styleguide:** tokens and components used in the docs.

## 9. Imagery plan

All from Unsplash or Pexels, free licence, credited in `store-data/credits.json`. Nothing marked Unsplash+ or "premium". No AI-generated people. Product shots must look like one studio: warm daylight, off-white or wooden backgrounds, clay tones. Crop all product images to 4:5; lifestyle to 3:2 or 16:9.

| Need | Search terms (Unsplash / Pexels) |
| --- | --- |
| Mugs | "handmade ceramic mug", "stoneware mug speckled", "pottery mug glaze", "ceramic cup white background" |
| Bowls | "handmade ceramic bowl", "stoneware bowls stack", "pottery bowl glaze" |
| Plates | "handmade ceramic plate", "stoneware plates table" |
| Vases | "ceramic bud vase", "stoneware bottle vase", "handmade vase dried flowers" |
| Planters | "ceramic planter handmade", "hanging ceramic planter", "terracotta glazed planter" |
| Process | "pottery wheel hands", "potter trimming", "glaze buckets", "kiln shelf pottery", "pottery studio shelves" |
| Seconds/cracked | "cracked ceramic bowl", "broken pottery" |
| Studio context | "pottery studio window light", "wedging table clay" |
| Docs strip | one wide crop of a shelf of pots |

Rules: one photo per product with consistent background where possible; if a search can't produce a match for a product, change the product to one the photos support, not the other way round. Faces are not needed; prefer hands. Max image weight: 200 KB per product image at 1200px (Shopify CDN serves resized WebP/AVIF).

## 10. Icons

Lucide only, stroke width 1.5, `currentColor`, 1.25em default. Bundled as inline SVG snippets in `snippets/sp-icon.liquid` (pack) so no icon font or extra request.

Pack icon set (16): `truck`, `package-check`, `shield-check`, `hand`, `flame`, `leaf`, `recycle`, `refresh-ccw`, `ruler`, `clock`, `map-pin`, `gift`, `heart-handshake`, `droplets`, `microwave`, `sprout`. Docs and demo theme use the same set plus `chevron-down`, `x`, `plus`, `minus`, `circle-alert`, `check`, `copy`, `external-link`.

## 11. Motion

| What | Motion | Duration |
| --- | --- | --- |
| Sticky bar show/hide | translateY(100%) → 0 | 200ms ease-out |
| Dialog open | opacity 0 → 1, scale 0.98 → 1 | 180ms ease-out; close 120ms |
| Accordion | height via `::details-content` / `interpolate-size` | 200ms ease-out; instant where unsupported |
| Bundle slot fill | background oat → paper-raised, photo fades in | 150ms |
| Product card hover | second image crossfade | 200ms |
| Countdown expiry | height collapse (only if "hide") | 200ms |

No scroll-triggered reveals. No parallax. Everything off under `prefers-reduced-motion: reduce`.

## 12. Accessibility

- Contrast as tabled in section 4; never text on photos without a solid panel behind.
- Focus: 2px `--ink` outline with 2px `--paper` offset on every interactive element, including swatches and accordion summaries. Text that only gets focus from a script (a dialog's title, the bundle count) has no ring.
- Tap targets 44×44px minimum (swatches are 44px tall including label).
- Dialog: native `<dialog>`, labelled, focus trapped, Escape closes, focus returns.
- Live regions: bundle count, add-to-cart status, error messages. Countdown not live.
- Swatches are radio inputs with visible text labels; colour is never the only signal (sold out uses a line and the word).
- Every image has alt text written from the product data ("Everyday Mug in Rutile Blue, 12 oz, on a wooden table").
- `lang="en-US"` on the demo theme. Prices in USD with `$`.
- Zoom to 200% without horizontal scroll at 1280px.

## 13. What to avoid

| Risk | What it would look like | How we avoid it |
| --- | --- | --- |
| Generic "earthy" template | Beige on beige, thin serif, stock vase, "Curated with love" | Strong ink text, brick primary, real glaze names, cone numbers, kiln dates, sizes in the UI. |
| Fake urgency | Evergreen countdown, "Only 2 left!" on everything | Countdown tied to a real (fictional) shipping cut-off date that ends; stock warning only when inventory is actually ≤3. |
| Fake social proof | Star ratings, "Loved by 10,000 customers" | No reviews widget, no counts. Trust badges state checkable facts: lead-free glazes, breakage replacement, where it's made. |
| Cliché trust badges | Shield icon + "Secure checkout" + "Fast shipping" in three equal boxes | Studio-specific claims, inline row on a band, no boxes, 4 items not 3. |
| Bundle builder as feature cards | Three equal cards with icons | Product grid + kraft-tag tray styled like a kiln shelf; slots numbered. |
| Rounded-everything | 16px cards, pill buttons and chips | Max 6px radius; rectangular test-tile swatches. |
| Fake "handmade" decoration | Brush-stroke underlines, script fonts, hand-drawn squiggles | None. The handmade feel comes from photos, grain texture and the chop mark only. |
| Mismatched stock photos | Mixed lighting, clashing glazes, one photo obviously a mass-made mug | Imagery rules in section 9; choose products to fit photos. |
| Section defaults leaking the demo look into Dawn | Sticky bar in brick and Fraunces inside Dawn | Native-first rules in section 1; nativeness screenshot test per section. |
| Docs that look like a default docs theme | Purple accent, Inter, card grid of "Features" | Custom minimal docs layout using demo tokens, dense tables, left nav. |
| All-caps tracked labels | "FEATURES", "SHOP NOW" | Only on test-tile labels; headings in sentence case. |
| Centered hero | Big centered line + two buttons | Asymmetric split hero, one button, photo bleeds to the edge. |

## 14. Styleguide page contents

`/pages/styleguide` in the demo theme (template `page.styleguide.json`) and `/styleguide` on the docs site.

1. **Header:** "Witherod Kiln: styleguide", version, date. Note: "Sections inherit the theme; this page shows them in the Witherod theme."
2. **Colour:** every token from section 4 as a swatch with name, hex and contrast ratio against paper. Glaze tokens as test tiles.
3. **Type:** each scale step rendered with its token name, size and font; a paragraph at body size at 66ch; a price row showing tabular numbers; Fraunces SOFT 0 vs 100 comparison.
4. **Spacing, radius, shadow:** spacing bars for each step; radius samples; the two shadows.
5. **Buttons and links:** every variant in every state (hover/focus/pressed/disabled/loading forced via classes).
6. **Inputs:** text, select, stepper; default, focus, error, disabled.
7. **Swatches:** all glazes; selected; sold out.
8. **Product card:** default, sold out, loading skeleton.
9. **The six sections, live:** sticky bar (forced visible, plus sold-out and error states), size guide (trigger + a static open copy of the dialog), bundle builder (empty, 2 of 3, complete, "just sold out" state via a demo product), trust badges (row and grid), FAQ (closed, open), announcement bar (countdown, final hour, expired message).
10. **Icons:** the full Lucide set used, with names.
11. **Empty states and 404 preview.**
