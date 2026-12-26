---
order: 3
section: sp-bundle-builder
title: Bundle builder
summary: Shoppers pick any N products from a collection and add them in one tap. A native automatic discount does the maths in the cart.
template: Any page
---

## What it does

Shoppers choose pieces from one collection until the tray is full, then add them all with one button. The tray shows the subtotal and an estimate of the saving. The discount itself is a normal Shopify automatic discount, so the cart and checkout always decide the price.

## Set it up

First the discount, in Shopify:

1. Go to **Discounts > Create discount** and choose **Amount off products**, then **Automatic discount**.
2. Enter the percentage, and under **Applies to** choose the collection for your bundle.
3. Under **Minimum purchase requirements** choose **Minimum quantity of items** and enter the number of pieces in a bundle.
4. Save.

Then the section:

1. Add **Bundle builder** to a page.
2. Choose the same collection and the same number of pieces.
3. When the discount is active, set **Discount shown** to the same percentage. Until then leave it at 0, and the tray shows a plain subtotal with no saving.
4. Mention the saving in the heading only once the discount is active.

## Good to know

- **The section only shows the deal.** It can't see whether the discount exists before something is in the cart. If you enter a percentage and the discount is missing or different, the estimate will be wrong and the cart will be right. After adding, the section reports what the cart really took off.
- The discount applies to any three or more pieces from the collection, however they were added. With four pieces, all four get it, not only three. If a shopper removes one and fewer than three remain, it stops.
- **If a piece sells out while someone is choosing,** they are told which one, their other picks stay, and nothing from the failed try is left in the cart.
- **A refused add can still fill the cart.** On our test store, one sold-out item made Shopify refuse them all. Asking for more than was left was also refused, but the pieces that fitted went in anyway. So the section checks the cart after every failed try and takes its own lines out again.
- If a piece sells out later, when it is already in a cart, Shopify's checkout handles it.
- Lines from one bundle share a hidden line property, `_bundle_id`. Your theme can use it to group them.
- It shows up to 24 products. With JavaScript off, they are plain links and the deal text still reads.
