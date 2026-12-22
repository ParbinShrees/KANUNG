# Step 18: low-stock alerts by email (short plan)

- **Database (additions only):** `variants.lowStockAlertedAt` (empty = may alert) and `site_settings.lowStockEmailsOn`
  (on by default). Tried on a throwaway TiDB first.
- **When:** "low" is the dashboard's rule, items for sale at or below the item's low-stock level (zero included). Checked
  after an online order is placed (its stock is held then and leaves the shop's free count) and after a till sale, for
  the items in that sale. Each item that is low and not yet alerted is claimed with a conditional update, so two sales
  at once still send one email, and gets its own email to the Email settings addresses.
- **Until restocked:** any stock change that adds free stock (stock in, adjustment, a cancelled order's hold given
  back) clears the mark when the item is above its level again, and so does raising the stock above a changed level.
- **Never blocks a sale:** checked after the sale is saved; errors are logged, the email is not awaited.
- **Switch:** "Low-stock emails" on the Email settings page (admins).
- **Low-stock level:** admins and managers set it per size and colour on the product page; saved with "Save changes".
- **Tests:** db test: one email per item, none again until restocked, till and online, switch off, failing email.
