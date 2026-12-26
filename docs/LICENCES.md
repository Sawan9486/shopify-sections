# Licences

What each part of the repo may be used for. Checked 17 Dec 2026 by reading each licence file, not the badges next to it.

## Our code: MIT

`pack/`, `scripts/`, `tests/`, `docs/` and `docs-site/` are under the MIT licence in the root `LICENSE`. The root `LICENSE` names what it does not cover: the demo theme folder and Dawn.

## Demo theme: Shopify's Skeleton licence (`themes/witherod/LICENSE.md`)

`themes/witherod/` started from Shopify's Skeleton theme (`shopify theme init`, Skeleton tag v1.0.0, CLI 5.2.8). Skeleton's README shows an "MIT" badge, but its `LICENSE.md` is Shopify's own licence: free of charge, you may use, copy, change, publish and distribute the theme, but "only to develop themes that integrate or interoperate with Shopify software or services" (or to sell them through the Shopify Theme Store), and "all other uses … are strictly prohibited". The copyright notice and licence must stay with every copy. So the demo theme can be public on GitHub and run on the dev store, but it is not MIT and must keep `themes/witherod/LICENSE.md` inside the folder. Our own additions in that folder (sections, snippets, CSS, JS) are written by us; the folder as a whole is still shared under Shopify's terms.

## Dawn: Shopify's licence, not redistributed (`themes/dawn/LICENSE.md`)

Dawn v16.2.0 carries the same Shopify licence (copyright 2021-present Shopify Inc.): use, change and publish freely, but only for themes that work with Shopify, keeping the notice; every other use is prohibited. We only need Dawn as a test theme, so it is fetched at build time by `pnpm themes:fetch` and git-ignored. It is never committed or shipped in release zips; the pack's sections are installed into a merchant's own copy of Dawn instead.

## Fonts: SIL Open Font License 1.1

Fraunces (© 2018 The Fraunces Project Authors) and Instrument Sans (© 2022 The Instrument Sans Project Authors), self-hosted as Latin-subset WOFF2 files fetched from Google Fonts. OFL allows use, embedding and redistribution, including in commercial work, as long as the fonts are not sold on their own and the licence goes with them. Full texts: `docs/licences/Fraunces-OFL.txt`, `docs/licences/InstrumentSans-OFL.txt`.

## Icons: Lucide, ISC (some icons MIT)

Lucide v1.94.0 SVGs, inlined in `themes/witherod/snippets/icon.liquid` (and in `pack/snippets/sp-icon.liquid`) with stroke 1.5. ISC licence, © 2026 Lucide Icons and Contributors. Icons derived from Feather (here: `check`, `chevron-down`, `clock`, `external-link`, `minus`, `plus`, `x`, and `circle-alert`, which was Feather's `alert-circle`) are MIT, © 2013-present Cole Bemis. Both licences only ask that the notice is kept. Full text: `docs/licences/Lucide-ISC.txt`.

## Photos: Unsplash License

Listed file by file, with author and source page, in `store-data/credits.json`.
