# Step 14: eSewa and Khalti payments (short plan)

**Dropped by the owner on 2026-12-21 and removed in step 19. Kept only as a record; do not build from it.**

Goal: the customer picks eSewa or Khalti at checkout, pays on that provider's page and comes back to a paid, confirmed order.
Cash on Delivery and bank transfer stay as they are.

## Data (one migration that only adds)

- `PaymentMethod` gains `ESEWA` and `KHALTI`.
- `AlertKind` gains `ONLINE_PAID` and `PAYMENT_PROBLEM`.
- New table `OnlinePayment`, one row per try: order, provider, amount, Khalti's `pidx`, the provider's transaction id, and a
  status: `STARTED`, `PAID`, `FAILED` or `REVIEW`. The row id is eSewa's `transaction_uuid`, so every try has a new one.

## Flow

1. Checkout places the order (stock held as now), then `POST /api/shop/orders/:number/pay` starts a try and the browser goes to
   the provider: a signed form post for eSewa, `payment_url` for Khalti.
2. The provider sends the customer back to `/order/:number`. **Nothing in the return address is read.** Loading an unpaid
   eSewa/Khalti order makes the server ask the provider about every open try.
3. Paid, with the right amount: in one transaction the try becomes `PAID`, the order becomes paid and confirmed, and the held
   stock goes out. Only the first request can claim the try, so coming back twice counts once.
4. Paid, but the amount is wrong, or the order is already cancelled or already paid: the try becomes `REVIEW`, and staff get a
   "Payment needs a check" alert (bell, email and the order page). Never dropped, never counted as a sale.
5. Not paid: the order stays unpaid with a "Pay again" button. "Pay again" first checks the earlier tries, so nobody pays twice
   because an answer was slow.

## Timer (every 5 minutes, as now)

- Checks open tries of the last 7 days, so a customer who paid and closed the page is still confirmed, and money for a
  cancelled order is still found.
- Before cancelling an expired order it asks the provider once more. If the provider cannot answer, it waits, up to 24 hours.

## Keys

`ESEWA_PRODUCT_CODE`, `ESEWA_SECRET_KEY`, `KHALTI_SECRET_KEY`, and `PAYMENTS_MODE` (`live`, anything else is test).
Only in `.env` and on Render. A method shows only when its keys are set. In test mode checkout says no real money is taken.

## Checks

API tests with a stand-in for the providers: paid return, wrong amount, same return twice, cancelled payment, money after
cancelling, expiry. Then one real try of each in test mode, and a design check on desktop and phone.

## Not doing

Refunds from the back office, switching provider on a placed order, eSewa or Khalti at the till.
