# Step 17: order tracking (short plan)

- **Database (additions only):** five empty time columns on `orders`: `confirmedAt`, `packedAt`, `shippedAt`,
  `deliveredAt`, `cancelledAt`. "Packed" is `packedAt` on a confirmed order, not a new status value, because adding a
  value to the status enum would change an existing column. Old orders keep empty times. Tried on a throwaway TiDB first.
- **Server:** a new staff action "pack" (confirmed, not yet packed). Shipping then needs a packed order. Every status
  change, including payment approve/reject and the unpaid-order timer, stamps its time in the same conditional update.
  After the change is saved, the customer gets an email if they gave an address; it is not awaited and its errors are
  only logged, so a failed email never stops a status change. Till sales (COMPLETED at once) are untouched.
- **Customer order page:** a step line (placed, confirmed, packed, shipped, delivered) with the time of each step. Old
  orders without times show the steps as done from their status, without a time. Cancelled orders show no line.
- **Shop:** "Track order" link in the header to a page asking order number and phone, which opens the order page.
- **Back office:** "Mark as packed" between confirm and ship, the same step line on the order, "Packed" in the list.
- **Tests:** a db test for the times, pack-before-ship, the email, and a failing email not stopping the change.
