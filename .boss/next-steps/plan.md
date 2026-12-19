# Next steps after the home page editor (2026-12-19)

A short planning pass, written inline and not through the full Boss pipeline, as the working rules in `progress-log.md` ask. It looks at where the project stands, what the `/unslop` audit found, and what to do next, in order.

## Where things stand

- Every planned screen is built and runs on MySQL: shop, cart, Cash on Delivery and bank-transfer checkout, order tracking, and in the back office Products, Stock, POS, Orders, Payments, Staff, Appearance (with occasion themes and the home page editor) and Reports.
- The last commit (`1cd1be6`, the home page editor) passed CI. The working tree is clean and matches GitHub.
- Nothing has changed since 2026-12-13. The plan is waiting on the owner's review (Next steps, item 1).
- On 2026-12-19 Docker Desktop was not running on this PC, so the local MySQL, the app and the database tests could not start. Starting Docker Desktop is the first thing to do before any click-through.

## `/unslop` audit (code-level, 2026-12-19)

The app could not be opened (Docker was off), so this audit read the code and the on-screen text instead of screenshots.

Verdict: **no real slop.** There are no gradients, glows, emoji, uppercase tracked labels, looping animations, `transition-all`, bold 700+ headings, odd pixel values or exclamation marks. The admin uses one stone ramp with a dark ink button, and the shop uses its own theme colours. Following the skill's rule for a clean screen, the findings are small refinements, not a redesign:

1. **Dashboard for cashiers and other roles without stock access** (`AdminPage.tsx`): it shows "Back office" and "Use the menu above to get started." That is a placeholder. A cashier should see the number of bank transfers waiting, with a link to Payments.
2. **Dead code**: `ComingSoonPage.tsx` and `ApiStatus.tsx` are no longer used (`COMING_SOON` is an empty list and nothing renders `ApiStatus`). Delete both and the empty route loop in `App.tsx`.
3. **Shop header wordmark** (`ShopLayout.tsx`): `tracking-wide` on the serif store name. This is display text, so it is allowed; leave it.

A screenshot-based `/unslop` pass belongs at the end of the owner's review, once the app is running and the owner has listed what to change.

## Next tasks, in order

1. **Owner review (waiting on the owner).** Start Docker Desktop, run `npm run dev`, then click through the shop and the back office and list what to change. A short checklist of what to open is in the progress-log. No new feature work starts before this list, except tasks 2 and 3, which are small and change nothing the owner would review.
2. **Small cleanup from the audit** (one short session): the cashier dashboard (pending transfers count and link) and deleting the two unused files. The reports service already counts transfers awaiting verification; reuse that query behind the `payments` area (cashiers cannot open Reports), with one API test.
3. **Owner's answers for hosting** (questions, not code): the hosting company and plan name, and whether it can run a Node.js app (for example cPanel's "Setup Node.js App"). If it cannot, the default is a small VPS for the Node API, using the hosting's MySQL or the VPS's own.
4. **Go-live preparation that needs no hosting access** (one session per item, after the owner's review):
   - Payment proofs are served from the public `/uploads` folder, so anyone with the link can open a customer's bank screenshot. Move them to a private folder and serve them only to signed-in cashiers and admins.
   - Serve the React build from the Node app in production (today only the dev server serves it), so the site is one app on one address.
   - A `DEPLOY.md` with exact steps: environment variables, `TRUST_PROXY`, HTTPS session cookies, `prisma migrate deploy`, the uploads folder outside the app folder, and a nightly `mysqldump` backup.
5. **Deploy to the real hosting** (needs the owner's hosting access; never put passwords in the log or chat). Then the handover guide (Task 14).

## Deferred

Everything under "Later" in the progress-log stays deferred until the owner asks for it.
