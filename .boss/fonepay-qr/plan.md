# Step 20: Fonepay QR, bank transfer and cash (short plan)

Goal: a customer can pay by scanning the shop's own Fonepay QR. No Fonepay account link or key.

- **Data (adds only):** payment method `FONEPAY`, and `fonepayQrUrl` in the store settings.
- **Same path as bank transfer:** proof screenshot, Payments queue, approve or reject, expiry. One helper says which
  methods need a proof, so there is no second flow.
- **Appearance:** upload, replace or remove the QR picture next to the bank details (admins only, as today).
- **Checkout:** Cash on delivery, Fonepay (only when a QR is uploaded; the server checks too), Bank transfer.
- **Order page:** the QR large, "Save QR", the exact amount, the order number for the remarks, then the proof form.
- **Payments:** shows which way was used, and warns that a screenshot can be faked.
- **Cash:** "Delivered, cash collected" shows on cash orders only; other orders say "Mark as delivered".
- **POS:** Cash, Fonepay, Bank transfer. Card and Wallet / QR stay readable on old sales.
- **Tests:** Fonepay proof to approval and to rejection, refused without a QR, cash order marked paid.
- **Not doing:** the QR on the POS screen, reading the amount from a screenshot, a QR with the amount inside.
