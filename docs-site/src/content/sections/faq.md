---
order: 5
section: sp-faq
title: FAQ
summary: Questions and answers on native details elements, with FAQPage structured data.
template: Any page
---

## What it does

Questions that open to show their answer. They work with the keyboard and without JavaScript, because they are the browser's own `<details>` elements. The section can also describe the page to search engines as an FAQ.

## Set it up

1. Add **FAQ** to any page and write your questions as blocks.
2. For a long list, add **Group title** blocks between them. You can link to a group with `#faq-` and its title, for example `#faq-shipping`.

## Good to know

- **Structured data is for correctness, not for looks.** Google currently shows FAQ results only for a small set of sites, so don't expect one.
- A page should have one FAQ description. If you use two FAQ sections on a page, turn **Output FAQPage structured data** off in one of them. If you forget, the section removes the second one in the browser.
- "Only one question open at a time" is a browser feature too. Browsers that don't know it simply let several stay open.
- "Expand all" loads a small script, under 1 KB. Without it, the section has no JavaScript.
