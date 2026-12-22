# Step 23: barcode labels (short plan)

- **Barcode:** Code 128 of the existing SKU, drawn in the browser with JsBarcode (MIT). No server or database change.
- **Labels page** `/admin/labels?ids=…` (admins and managers): one row per saved size and colour of the chosen products,
  with a quantity box that starts at the current stock (0 or more). Format: A4 sticker sheet (3 × 8, 70 × 37 mm) or
  50 × 25 mm labels (one per page, for label printers). Preview on screen; "Print" prints only the labels, at exact sizes
  through `@page`.
- **Each label:** shop name, product name, size, colour, price (the size's own price, else the product's; not a running
  sale), barcode, SKU as text.
- **Ways in:** "Print labels" on a saved product's page; on the products list, a checkbox on every row and "Print labels"
  for the chosen ones (publishing still acts only on chosen drafts).
- **Checks:** unit test for the copies per row; in the click-through, decode the printed labels' barcodes back to the SKU.
