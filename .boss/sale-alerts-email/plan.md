# Sale alerts and email (Next steps 4 and 7), short plan (2026-12-19)

Written inline, not through the full Boss pipeline, per the working rules in `progress-log.md`.

## Step 4: sale alerts, in the back office and by email

- **Data.** New table `alerts` (kind, order, time) and one column per staff user, `alertsSeenAt`. An alert is unread for a user when it is newer than their `alertsSeenAt`; opening the list sets it to now. No per-user rows.
- **Kinds.** Order placed online (not paid yet), proof sent (not paid yet), payment approved (paid), payment rejected (not paid), COD marked paid (paid), POS sale (paid). Paid / not paid follows from the kind.
- **Who sees what.** Admins all; managers the order kinds (placed, COD paid, POS sale); cashiers the payment kinds (proof sent, approved, rejected); stock staff none. Kept next to the role table in `access.ts`.
- **Where they are made.** After each sale or payment change commits, in the order and POS services: `notifySale(kind, orderId)`. It never throws, so a mail problem never undoes a sale.
- **Email.** `nodemailer` with Gmail SMTP and an app password from `.env` (`SMTP_USER`, `SMTP_PASS`, empty in `.env.example`). Plain-text mail: kind, order number, customer, items, total, paid / not paid, and a link to the order. With no SMTP login or no receiving address, the mail is printed in the server console instead.
- **Email settings (admins only).** A new "Email" page: receiving address(es), a switch for sale emails, and "Send a test email". Saved on `sitesettings`. The dashboard tells admins "Add an address to receive sale emails" until one is set.
- **Back office.** A bell in the header with the unread count (checked when a page opens and every minute) and a list of the last 30 alerts. Each links to the order (managers and admins) or to Payments (cashiers).
- **Tests.** Placing an order makes an alert that an admin and a manager see but a cashier does not; a proof makes one a cashier sees; opening the list clears the count; email settings save and refuse a bad address.

## Step 7 (later, same Email page): daily summary

A switch and a time (default 20:00 Nepal time) on the Email page, and a one-minute check in the server that sends the day's summary once per day after that time (the last sent date is saved, so a restart does not send it twice). Reuses the mailer and the report queries.

## Risks

- Gmail limits a personal account to about 500 emails a day; one mail per sale is far below that for one shop.
- The app password is a secret: only in `.env`, never in the log, chat or git.
