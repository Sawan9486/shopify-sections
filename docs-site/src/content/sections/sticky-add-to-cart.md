---
order: 1
section: sp-sticky-atc
title: Sticky add to cart
summary: A bar at the bottom of product pages that appears after the main Add to cart button scrolls away. It follows the selected variant and sold-out state.
template: Product pages
---

## What it does

The bar slides in once the main Add to cart button has left the top of the screen, and leaves when the button is back. It shows the variant, price and quantity chosen in the main form. Changing the variant in the bar changes the main form too, with the address and photo that go with it.

If every variant is sold out, the bar isn't there at all.

## Set it up

1. Add **Sticky add to cart** to the product template. Its place in the list doesn't matter.
2. In a theme with a cart drawer or notification built like Dawn's, leave **After adding** on "Stay and update the cart". Otherwise choose "Go to the cart page".
3. If the bar doesn't follow the main form, set **Main product form** to a CSS selector for it. The default finds the form in Dawn and in most themes.

## Good to know

- The page keeps the bar's height free at its end, so the footer stays reachable. Nothing moves when the bar appears.
- The bar sits low in the stacking order (`z-index: 2`). Headers, drawers and cookie banners stay on top.
- It adds the quantity from the main form, and shows it when it is more than one.
- If Shopify refuses the add, its own words appear above the bar, for example "The product 'Everyday Mug - Tenmoku' is already sold out."
- After a successful add it sends the event `section-pack:cart:added`, with the added line in `event.detail.items`.
- It needs JavaScript. Without it, shoppers use the main button as usual.
