# Step 16: discount codes and sales (short plan)

- **Data** (one migration, additions only): `DiscountCode` (code, PERCENT or AMOUNT, value, start, end, minimum order,
  number of uses, uses so far, on/off), `Sale` (name, PERCENT or AMOUNT, value, start, end, on/off) linked to chosen products
  and categories, and `Order.discountCode` (the code as typed, for receipts). `Order.discount` already exists. Tried on a throwaway TiDB first.
- **Dates:** the admin picks days; a code or sale runs from the start day's 00:00 to the end day's 24:00, Nepal time.
- **Server only** (`services/discount.service.ts`): the best running sale lowers each item's price wherever the server
  prices items (online orders and the till both go through `snapshotLines`, and the shop's product pages).
  A sale on a main group also covers its subgroups. The code then comes off the order total: checked and counted in the
  same transaction as the order, so the last use cannot be taken twice. `POST /api/shop/quote` gives the checkout page the
  server's prices, subtotal, discount and total; the browser only shows them.
- **Shown:** the old price struck through in the shop; subtotal and discount on the order page, admin order page and till receipt (emails already show it).
- **Profit:** item prices already include sales; code discounts are subtracted from profit.
- **Back office:** "Discounts" for admins and managers (the products area): create, change and switch off codes and sales.
- **Not doing:** codes at the till, giving a use back when an order is cancelled, stacking two codes.
