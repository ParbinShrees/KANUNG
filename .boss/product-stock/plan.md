# Step 22: add stock from the product page (short plan)

- **Server:** `POST /api/stock/movements/batch` under the same `/stock` guard (`ACCESS.stockMove`) and the same rules as
  `/stock/movements`: reason PURCHASE, DELIVERY or RETURN, whole quantities 1 to 100,000, optional note. Up to 200 lines,
  each size and colour once. `recordStockInMany` runs the same stock-in step as `recordStockIn` for every line in one
  transaction, so each addition writes its StockMovement and nothing is half saved. The stock number is only ever
  changed through that step, never set. The answer gives each variant's new stock.
- **Product page:** for saved products, when the person may move stock: "Add stock" opens a quantity box per saved size
  and colour, a reason and one "Save stock" button. A ref guard plus the disabled button stop a double click. Enter in a
  quantity box saves the stock, not the product. After saving, only the stock numbers in the page's copy of the product
  change, so unsaved edits to name, price, sizes or photos stay.
- **Products list:** a second "Add product" button below the list.
- **Not doing:** taking stock out here (the Stock page does that), adding stock to unsaved sizes (they get opening stock when the product is saved).
