---
order: 2
section: sp-size-guide
title: Size guide
summary: A dialog with a size table from a metaobject, so one table serves many products. Shoppers switch between cm and inches.
template: Product pages
---

## What it does

A button opens a dialog with the size table that belongs to this product. Values are stored once, in cm and ml. Shoppers switch to inches and fl oz, and their choice is remembered. A product without a guide shows no button.

## Set it up

The table lives in a metaobject, so you write it once and link it from every product it fits.

1. Go to **Settings > Custom data > Metaobjects > Add definition**. Name it **Size guide**, with the type `size_guide`, and turn on **Storefronts access**.
2. Add these fields:

   <table role="table" aria-label="Fields of the metaobject">
   <thead role="rowgroup">
   <tr role="row"><th role="columnheader" scope="col">Name</th><th role="columnheader" scope="col">Key</th><th role="columnheader" scope="col">Type</th><th role="columnheader" scope="col">Required</th></tr>
   </thead>
   <tbody role="rowgroup">
   <tr role="row"><th role="rowheader" scope="row">Name</th><td role="cell" data-label="Key"><code>name</code></td><td role="cell" data-label="Type">Single line text</td><td role="cell" data-label="Required">Yes</td></tr>
   <tr role="row"><th role="rowheader" scope="row">Columns</th><td role="cell" data-label="Key"><code>columns</code></td><td role="cell" data-label="Type">Single line text, list</td><td role="cell" data-label="Required">Yes</td></tr>
   <tr role="row"><th role="rowheader" scope="row">Column units</th><td role="cell" data-label="Key"><code>column_units</code></td><td role="cell" data-label="Type">Single line text, list</td><td role="cell" data-label="Required">Yes</td></tr>
   <tr role="row"><th role="rowheader" scope="row">Rows</th><td role="cell" data-label="Key"><code>rows</code></td><td role="cell" data-label="Type">JSON</td><td role="cell" data-label="Required">Yes</td></tr>
   <tr role="row"><th role="rowheader" scope="row">Notes</th><td role="cell" data-label="Key"><code>notes</code></td><td role="cell" data-label="Type">Rich text</td><td role="cell" data-label="Required">No</td></tr>
   <tr role="row"><th role="rowheader" scope="row">Measuring image</th><td role="cell" data-label="Key"><code>measuring_image</code></td><td role="cell" data-label="Type">File (image)</td><td role="cell" data-label="Required">No</td></tr>
   </tbody>
   </table>

3. Add an entry. Give each column one unit: `cm`, `ml`, or `-` for text. Each row is a list with one value per column:

   ```json
   [
     ["Everyday Mug", 355, 9.5, 8.5, 11.5],
     ["Big Morning Mug", 475, 11, 9, 12.5]
   ]
   ```

4. Go to **Settings > Custom data > Products** and add two definitions: `custom.size_guide` (a reference to the metaobject **Size guide**) and `custom.size_guide_highlight` (single line text).
5. On each product, choose its guide. In the second field, write the name of its row, for example `Everyday Mug`. That row gets the mark "This piece".
6. Add **Size guide** to the product template.

To open the guide from your own button, for example under the variant picker, give any element the attribute `data-size-guide-open` and set **Button style** to "None":

```html
<button type="button" data-size-guide-open>Size guide</button>
```

## Good to know

- Inches show one decimal (1 in = 2.54 cm). Fluid ounces are whole numbers (1 US fl oz = 29.5735 ml).
- If a piece comes in several sizes, name its rows with a comma, like `Bud Vase, Short` and `Bud Vase, Tall`. Highlighting one marks both, because the metafield belongs to the product and not to a variant.
- If a row has too many or too few values, shoppers see no button and the theme editor says why.
- With JavaScript off, the metric table is printed on the page.
