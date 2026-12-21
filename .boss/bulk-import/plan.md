# Step 21: Bulk import of products (short plan)

Goal: an admin or manager adds a whole shop's products from one Excel or CSV sheet and a folder of photos, safely.

- **The browser reads the sheet**, so Render's small memory never holds a file. `read-excel-file` (MIT, maintained) is loaded
  only on this page; CSV is read by a few lines of our own.
- **Check, then add.** The page checks every row, shows mistakes by row number, and saves nothing until "Add". The server
  checks every item again.
- **One item per request, all or nothing**, always as Draft, with opening stock through a stock movement as usual. An item with
  a mistake in any row is left out whole.
- **Codes:** the owner's own code becomes `Product.productCode` (already unique and searchable). Codes already in the shop are
  skipped. `KAN-` stays reserved for codes the system makes.
- **Photos:** matched by file name, shrunk in the browser, sent one at a time to a fixed place (1st, 2nd, ...). A place already
  filled is skipped, so "Try the rest again" is always safe.
- **Categories:** `Women > Kurtas`, or just `Kurtas` when only one group has it. Unknown ones can be made from the preview.
- **Publish** several drafts at once on the Products page.
- **Price per size:** a row's own price is kept on that size. Editing a product no longer overwrites different cost prices
  unless the cost is changed.
- **Data:** no migration needed.
- **Not doing:** updating existing products from a sheet, AI-written text, HEIC photos.
