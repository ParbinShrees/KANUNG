# KANUNG Progress Log

## Working rules

**LEAN, UI-FIRST MODE (owner's instruction, 2026-12-12; this overrides anything below or in the archive).** The owner has spent a lot of credit and still has no screens to use. From now on the goal is visible, working screens, fast. Each task is a thin slice the owner can click through, built in one short session.

- **Scope per task:** only what the slice in "Next steps" says. No extra hardening, no edge-case races, no polishing beyond the slice. Note anything else in one line under "Later" and move on.
- **No heavy process.** Do not run the Boss pipeline (no PRD/architecture/dev-verify/review/QA stages, no independent verifier, no browser QA runs). Do not use subagents or parallel agents. Use `/boss` only for a short planning pass on the two big features (online checkout with payments, and the MySQL move), and keep that to one short document.
- **Tests: essentials only.** For each slice, a few API tests for the main path and one key failure (for example "not enough stock"). No coverage targets. Keep the existing tests and the one Playwright smoke test passing; do not add new browser tests until "Later".
- **UI:** build with the shared components, then run `/unslop` once at the end of the slice (not on every small change).
- **Check it yourself quickly:** `npm run dev`, open the new page, click the main path once. Leave the app running for the owner.
- **Commit and push** after each working step, with short messages. **No AI attribution** in commits, PRs or repository metadata.
- **Log briefly.** One entry per slice, at most 8 lines: what you can now see and where (URL), what was skipped, anything the owner must do. Questions go under "Open questions" in one or two lines with your default; keep working on the default. Do not stop for review between slices; stop only if truly blocked.
- **Read only what you need.** Read this file (short) and the code you change. The old detail is in `docs/progress-log-archive.md`; open it only if you need a specific past decision.
- **Re-read this file from disk before editing it**; the owner and the project planner also edit it.

## Project goal

Build a website for a customer who owns a clothing store. The site has two parts in one application:

1. **Storefront (front of the site, public)**
   - Customers can browse the clothing products.
   - Customers can view product details (photos, price, sizes, colors, availability).
   - Customers can buy the products (cart and checkout).

2. **Admin / Inventory management (back of the same site, staff only)**
   - Add, edit, and remove products.
   - Track stock quantity per product, size, and color.
   - Record stock in (purchases, deliveries) and stock out (sales, damage, returns).
   - Low-stock alerts and out-of-stock status.
   - Orders management (view, update status).
   - Reports on sales and stock levels.
   - Staff login so only authorized people can access the back office.

Both parts share the same product data, so a stock change in the back office is reflected immediately on the storefront.

## Status (2026-12-19)

**Working screens (all on MySQL, CI green on the last commit):** staff login and password screens, Staff page, admin Products, Stock (with low-stock on the dashboard), POS with printable receipt, Orders, Payments (bank-transfer approval), Appearance (colours, fonts, logo, banner, announcement, store and bank details), Reports, and the public shop (home, product list, product page, cart, Cash on Delivery and bank-transfer checkout, order tracking).

**Not done yet:** the owner's own look at the whole thing, and the layout editor (drag-and-drop, many section types). A free 1-month trial deployment is planned with no card needed (Next step 13); the app side is partly ready.

## Decisions (made by the owner, 2026-12-12)

- **Tech stack:** React (frontend) and Node.js (backend). Database is **MySQL** (moved from MongoDB, 2026-12-13, Task 13).
- **Checkout payment methods (online):** Cash on Delivery, Bank Transfer and Fonepay (the shop's own QR). No eSewa, Khalti or cards (owner, 2026-12-21; steps 19 and 20). A bank-transfer or Fonepay order is not complete until a cashier verifies the payment and approves it.
- **In-store sales:** walk-in customers who buy in the shop are recorded as a separate transaction type (in-store / point of sale).
- **Stock model:** tracked per variant (product + size + color), with a unique code per product and per variant so products with the same name are never mixed up.
- **Appearance:** the admin can change the store layout, theme and text colors from the back office without code changes, and can create custom themes for days, occasions and seasons.
- **Hosting:** for the customer's free 1-month trial, no card: Render free (app), TiDB Cloud Starter (database), Cloudinary (photos), Apps Script in the shop's Gmail (email), cron-job.org (keep awake) (owner, 2026-12-20; see Next step 13). Oracle Cloud Always Free is the later option once a card is available. The original plan, kept as the later option: website and Node.js backend run on the owner's web hosting plan; production database is **MySQL** on that hosting. Local development now also uses MySQL (via a local server or Docker for tests); connecting to the real hosting account is still a go-live step (no hosting access yet).
- **Photos:** stored on the hosting's disk, behind a small storage layer.
- **In-store payment methods:** cash, Fonepay and bank transfer (owner, 2026-12-21; step 20).
- **Staff login rules:** 8-hour sessions; passwords 8 to 128 characters; admin can reset a password; staff change their own; STAFF does stock in/out only, MANAGER and ADMIN do adjustments; ADMIN and MANAGER can use the POS; CASHIER and ADMIN verify payments.
- **Boss documents** in `.boss/` are committed to GitHub.
- **Prisma 6.19**: the MySQL move removes the reason it was pinned (Prisma 7 has no MongoDB support), but upgrading it is a separate, deferred change (see Later); its 4 dev-only audit warnings stay accepted until then.


## Open questions

Answer any of these in one line; each has a default that is already in use.

- Unconfirmed orders are cancelled automatically after 48 hours (bank transfers waiting for the cashier are kept). Should Cash on Delivery orders wait longer? Default: same 48 hours.
- Rejected bank transfer: the order is cancelled and the customer is told to call. Should they be able to send a new proof instead? Default: no.
- Bank details are edited under Appearance. Fill them in before taking bank transfers.
- Fonts are ones every device already has. Want a specific web font? Default: keep these.
- The optional 3D showcase (step 10b) needs a paid Meshy or Tripo account. Want it? Default: build only the free automatic showcase (10a) for now.

## Next steps (2026-12-19)

Same lean rules. Short plan and the `/unslop` audit: `.boss/next-steps/plan.md`. In order:

1. **Owner review, then a short fix list (waiting on the owner).** Start Docker Desktop, then `npm run dev`. Open, in this order: the shop at http://localhost:5173 (a product, add to cart, checkout once with Cash on Delivery and once with bank transfer, then the order page), then http://localhost:5173/admin (Products, Stock, POS sale, Orders, Payments, Staff, Appearance with a test theme, Reports). Write what you want changed under "Open questions" or tell Claude. No new feature work before this list, except step 2.
2. ~~**Small cleanup from the `/unslop` audit**~~ Done 2026-12-19 (see Log).
3. ~~**Keep payment proofs private**~~ Done 2026-12-19 (see Log).
4. ~~**Sale alerts for the admin, in the back office and by email**~~ Done 2026-12-19 (see Log).
5. ~~**Forgot password for staff**~~ Done 2026-12-19 (see Log).
6. ~~**Cost, sale price and profit**~~ Done 2026-12-19 (see Log).
7. ~~**Daily summary email**~~ Done 2026-12-19 (see Log).
8. ~~**Customer accounts on the shop**~~ Done 2026-12-20 (see Log).
9. ~~**A better-looking UI overall**~~ Done 2026-12-20 (see Log).
10. **Automatic product showcase** (after step 12, the language switch) (owner, 2026-12-19; inspired by https://github.com/alagappan567/shoe-showcase — that repo has only prompts, notes and screenshots, its code is private; take ideas, not its look or assets). Works for any clothes, shoes or T-shirts with no extra work by the admin:
    - (a) ~~**Automatic, free, for every product:**~~ Done 2026-12-20 (see Log). when the admin uploads a photo, the server removes its background (open-source model, no paid service), picks the photo's main colour, and the shop shows the item on a stage in that colour with a soft shadow and a slight tilt that follows the mouse or phone. Product pages and the home page "New in" use it. Pick a background-removal model whose licence allows a commercial shop (not AGPL or non-commercial), that runs on the planned free Oracle ARM machine in modest memory, and keep the original photo so a bad cut-out can be switched off per photo. New screen text goes through the Nepali word list.
    - (b) **Optional 3D, per product:** a "Make 3D" button sends the cut-out photo to an image-to-3D service (Meshy or Tripo, roughly $0.20–0.60 per model), gets back a 3D model, scales and turns it the same way as every other model, and the product page shows it so customers can spin it. Best for shoes and bags; flat T-shirts look better with (a). Needs a paid account and API key (see Open questions).
11. **Reset password and staff roles: already built**, check them in the review. Admins reset any staff password from the Staff page (the person must change it at next sign-in), and everyone changes their own under "Change password". Admin, Manager, Cashier and Staff each see only their own menu items and pages (table in `kanung-backend/src/services/access.ts`).
12. ~~**English and Nepali on the shop**~~ Done 2026-12-20 (see Log). (owner, 2026-12-20). A language switch in the nav bar, "English | नेपाली", on the shop and in the back office. The choice is remembered in the browser. All fixed interface text (menus, buttons, labels, messages, checkout, order tracking, emails' fixed wording later) comes from two word lists, English and Nepali, so nothing is hard-coded per page; prices show as "Rs" in both. Text the admin types (product names, descriptions, home page headline, announcement) shows as typed; a Nepali field per product is a later option if the owner wants it. Default language: English. **Do this next, before step 10** (owner, 2026-12-20: "move it ahead"); step 9 is already done, so each screen is translated once.

**Email setup (owner, 2026-12-19).** Steps 4, 5, 7 and 8 send email through the shop's Gmail account (owner gave `kanung0@gmail.com`) using a free Gmail app password over SMTP. No paid email service. **Nothing is hard-coded.** The Gmail login (sending address and app password) lives only in `kanung-backend/.env` (`SMTP_USER`, `SMTP_PASS`), with empty placeholders in `.env.example`; never commit it, never put the app password in the log or chat. **The admin changes the rest in the back office** (owner, 2026-12-19): an "Email" section under settings (admins only) with the address(es) that receive sale emails and the summary (owner, 2026-12-19: mail goes **from** `kanung0@gmail.com` **to** the addresses set here; no default — until one is set, the dashboard shows "Add an address to receive sale emails" and emails are only printed in the server console), switches to turn sale emails and the daily summary on or off, the summary time (default 8 PM Nepal time), and a "Send a test email" button. These are saved in the database, so a change needs no restart and no code. When they are empty, emails are printed in the server console so everything still works locally. The owner creates the app password themselves (Google Account, Security, 2-Step Verification on, App passwords) and pastes it into `.env`; `SETUP_GUIDE.md` gets these steps. The same rule holds for any other key, such as a 3D service key in step 10b.

**Free trial deployment (owner, 2026-12-20: "deploy now, free, so the customer can try it for 1 month").** Plan only; nothing is deployed and no accounts are made until the owner says go. Secrets never go in the code, the log or chat.

**Owner has no card (2026-12-20), so Oracle Cloud is out for now.** Its plan and `DEPLOY.md` stay in the repo for later (Oracle needs a card to sign up). Parts A and B below are done and still used.

**Chosen setup, no card anywhere:** five free services, each signed up with Google or GitHub, no card. Confirm "no card" on each sign-up page; free terms change often.
- **App and website: Render free web service** (Singapore region, address like `kanung.onrender.com` with free HTTPS). Deployed straight from the public GitHub repo; settings and secrets typed into Render's "Environment" page, never in the code.
- **Database: TiDB Cloud Starter** (works like MySQL, so Prisma and the existing migrations are reused; about 5 GB free; TLS connection required).
- **Photos and payment proofs: Cloudinary free** (about 25 GB of storage and traffic a month in total). Payment proofs are stored as private files that only signed-in cashiers and admins can open.
- **Email: a small Google Apps Script in the shop's Gmail (`kanung0@gmail.com`).** The app sends each email to the script over HTTPS, and the script sends it from that Gmail. Free, still from the real Gmail address, works where Gmail's normal ports are blocked. A secret key in Render's settings stops anyone else from using it.
- **Keeping it awake: cron-job.org** opens the shop's health page every 10 minutes. The app then never sleeps, so the first customer doesn't wait a minute, and the 8 PM summary and the order-expiry check run as they do today.

Limits to know (all checked 2026-12-20; recheck before signing up):
- Render free: 750 hours a month, which is just enough for one app running all month (744 hours); 512 MB memory; bandwidth is limited (Render cut it in 2026, so heavy photo traffic goes through Cloudinary, not Render); files written to its disk are lost on every restart (hence Cloudinary); Gmail's normal ports are blocked (hence the Apps Script). If cron-job.org stops, the app sleeps after 15 minutes and wakes in about a minute on the next visit.
- TiDB Starter: about 5 GB of data and a monthly request allowance; far more than a trial needs. If the allowance runs out, it slows down until the next month.
- Cloudinary free: about 25 credits a month (1 credit = 1 GB stored or 1 GB served or 1,000 resizes); fine for a few hundred product photos.
- Apps Script: about 100 emails a day from a normal Gmail account; fine for a trial (one email per sale plus the summary).
- **Product showcase (step 10a):** removing photo backgrounds with an AI model may not fit in Render's free 512 MB memory. Check it when step 10a is done; if it doesn't fit, cut out the background when the admin uploads (in the admin's browser) instead of on the server.
- Backups: no automatic copy is included. Once a week, run one `mysqldump` command from the owner's PC to save the database (in the new `DEPLOY.md`).

13. **Free trial deployment, step by step** (one session per part):
    - ~~**A. Make the app deployable**~~ Done 2026-12-20 (see Log). The Node app serves the built website, so shop, admin and API share one address.
    - ~~**B. Write `DEPLOY.md`**~~ Done 2026-12-20 (see Log), for Oracle Cloud. Kept for later; part D writes the no-card version.
    - ~~**C. Code changes for the no-card setup**~~ Done 2026-12-20 (see Log). **C. Code changes for the no-card setup** (in the repo, tests for the main path): (1) photos and payment proofs saved to Cloudinary when its settings are present, to the local folders otherwise (local development unchanged); proofs private, opened through signed links for staff only. (2) Email sent through the Apps Script web address when `MAIL_RELAY_URL` and its secret are set, through Gmail's app password otherwise (as today). (3) Database connection with TLS for TiDB, and run every migration on a throwaway TiDB first. (4) A `render.yaml` so Render knows how to build and start the app. No secrets in any file.
    - ~~**D. Write `DEPLOY-FREE.md`**~~ Done 2026-12-20 (see Log). **D. Write `DEPLOY-FREE.md`**: exact clicks for each sign-up, the Apps Script code to paste, the settings to type into Render, the cron-job.org job, the first admin, the live check list, the weekly backup from the PC, and how updates deploy (push to GitHub; Render rebuilds by itself).
    - ~~**E. Owner: create the five free accounts**~~ Done 2026-12-20 (see Log); live at https://kanung.onrender.com. **E. Owner: create the five free accounts** (Render with GitHub; TiDB Cloud, Cloudinary and cron-job.org with Google; the Apps Script inside `kanung0@gmail.com`). Owner types every secret into Render themselves; never in chat.
    - **F. Deploy and check on the live address:** shop, both checkouts, proof upload, admin sign-in, a POS sale, a sale email arriving, "Send a test email", the 8 PM summary, the language switch.
    - **G. Hand to the customer:** the address, their admin sign-in (they change the password on first sign-in), and bank details and Email settings filled in.

### Next features (owner, 2026-12-21; Claude in VS Code builds these, in this order)

**Order now (owner, 2026-12-21): 19, 20, 21, then 15, 16, 22, 17, 18, then 23, 24, 25 (owner, 2026-12-22).** The shop takes only bank transfer, Fonepay and cash: no eSewa, no Khalti, no cards. One slice per session, same lean rules. The shop is live on Render free, so every push to `main` goes live: push only when CI-ready, and keep database changes to additions (they run on TiDB at deploy).

14. ~~**eSewa and Khalti payments**~~ Built 2026-12-21, then dropped by the owner the same day (the shop has no eSewa or Khalti account). Step 19 removes it. Do not test it or set keys.
19. ~~**Remove eSewa and Khalti completely**~~ Done 2026-12-21 (see Log). Take out what step 14 added (commits `28e3802`, `7b919dc`, `269dac1`): server code and routes, the timer check, checkout and order-page screens, back-office tries and alerts, Nepali words, tests, the settings in `.env.example` and `render.yaml`, and the "eSewa and Khalti" part of `DEPLOY-FREE.md` and `DEPLOY.md`. Mark `.boss/online-payments/plan.md` as dropped.
    - Remove by hand or with a careful revert: keep this log and anything later work uses. Cash on Delivery, bank transfer, order expiry and POS must work as before.
    - **Database:** the step 14 migration has already run on the live TiDB, so never edit or delete that migration file. Add a new migration that drops `onlinepayments` and the unused values. First confirm no order or payment uses them (the keys were never set, so there should be none); if any row does, stop and ask the owner. Try it on a throwaway TiDB first. Push the code removal first and the database change after that deploy is live, so the running shop never looks for a table that is gone.
    - Owner, after it is live: delete `PAYMENTS_MODE`, `ESEWA_PRODUCT_CODE`, `ESEWA_SECRET_KEY` and `KHALTI_SECRET_KEY` in Render's Environment page if they are listed there.
20. ~~**Fonepay QR, bank transfer and cash**~~ Done 2026-12-21 (see Log).
    - Checkout offers three ways: **Fonepay**, **Bank transfer** and **Cash on delivery**. No Fonepay account link or key: the admin uploads the shop's own Fonepay QR picture next to the bank details (Appearance), and can replace or remove it. Fonepay shows only when a QR is uploaded.
    - After ordering with Fonepay, the order page shows the QR large enough to scan, a "Save QR" button for people paying on the same phone, the exact amount and the order number to write in the remarks. Then the screenshot upload that bank transfer already has, and the same approval under Payments. The queue shows which way was used. Bank transfer stays as it is.
    - Staff must check the money in the bank or Fonepay app before approving; a screenshot alone can be faked. Say so on the Payments page.
    - Cash on delivery already works: staff press "Delivered, cash collected" and the order becomes paid. Keep it, and check that it is clear.
    - In-store sales (POS): offer Cash, Fonepay and Bank transfer; hide Card and Wallet / QR. Old sales with those keep showing correctly.
    - Tests: a Fonepay order from proof to approval and to rejection, Fonepay hidden without a QR, a cash order marked paid.
21. ~~**Bulk import of products (needed before the shop's launch)**~~ Done 2026-12-21 (see Log). An "Import products" page for admins and managers.
    - **Sheet:** download a ready Excel template with an example; upload `.xlsx` or `.csv`. One row per size and colour: item code, name, category, brand, description, size, colour, sale price, cost price, stock, low-stock level. Rows with the same item code become one product. Prices in rupees. The item code is the owner's own (such as `TSH-001`) and is kept with the product, unique and searchable.
    - **Photos:** choose or drop a whole folder. Files are matched by item code: `TSH-001.jpg`, and `TSH-001-2.jpg` for more photos. Ignore upper and lower case. List photos without an item and items without a photo.
    - **Check first, then add:** show a preview with every mistake by row number (missing price, unknown category, repeated size and colour, code already in the shop). Nothing is saved until the person presses "Add"; rows with mistakes are never half-saved. Unknown categories can be created from the preview.
    - Every item is added as **Draft**, with stock recorded as opening stock. A "Publish" button for several chosen drafts at once. Importing the same sheet twice must not make copies or add stock again: codes already in the shop are skipped and listed.
    - Render free has little memory: read the sheet in small parts, send photos one at a time with a progress count, shrink big phone photos in the browser first, and let failed photos be retried without starting over. Pick a maintained Excel library.
    - Tests: a good sheet, a sheet with mistakes saves nothing wrong, the same sheet twice, photo matching. Try it with about 100 items.
    - Not in this step: AI-written names and descriptions (would need a paid key; ask the owner first).
15. ~~**Product showcase: browser cut-outs**~~ Done 2026-12-22 (see Log). Was: already built as step 10a, waiting for the owner's review. Left to do: the live shop on Render free shows original photos, because the background remover needs about 1 GB of memory and Render free has 512 MB. Make the cut-out in the admin's browser when the photo is uploaded, so it works on free hosting too. Paid 3D (10b) stays off unless the owner asks.
16. ~~**Discount codes and sales**~~ Done 2026-12-22 (see Log). The admin makes a code (percent or fixed amount, start and end dates, optional minimum order and number of uses) or a sale on chosen products or categories, such as 10% off for Dashain. The shop shows the old and new price; checkout takes a code. The server works out the discount, never the browser. Receipts, emails, reports and profit use the discounted price. `Order.discount` already exists.
22. ~~**Add stock from the product page, and a second Add product button**~~ Done 2026-12-22 (see Log). (owner, 2026-12-22; before step 17). (1) On the admin product page, staff who may move stock add stock for each saved size and colour: an "Add stock" button, a quantity box per row, and one save. Use the existing stock movement service and `/stock/movements` rules, so every addition is in stock history; never overwrite the stock number directly. Show the new stock straight after saving, stop a double click from adding twice, and don't lose unsaved edits to the product. (2) On the admin products list, a second "Add product" button below the list; keep the one at the top.
17. ~~**Order tracking**~~ Done 2026-12-22 (see Log). The order page already shows the status when the customer enters their phone number, and My account lists their orders. Add a clear step line (placed, confirmed, packed, shipped, delivered) with the time of each step, a "Track order" link in the shop, a "packed" step for staff, and an email to the customer when the status changes, if they gave an address.
23. ~~**Barcode labels**~~ Done 2026-12-22 (see Log). (owner, 2026-12-22; build 23, 24, 25 in order, one at a time). Print labels per size and colour from a product's page and for several chosen products. Each label: shop name, product name, size, colour, price, a Code 128 barcode of the existing SKU, and the SKU as text. The number of labels starts at the current stock and can be changed. A4 sticker sheets and 50 × 25 mm labels.
24. ~~**Camera scanning in Point of sale**~~ Done 2026-12-22 (see Log). A "Scan with camera" button (phones and webcams) that reads those labels and adds the exact item, with a beep and the price shown. The camera stays open for the next item; one scan never adds the same label twice. Must work on Android Chrome, iPhone Safari and Windows Chrome. Aim: under 1 second per scan, measured time written down. Typing and USB scanners keep working.
25. ~~**Find by photo in Point of sale**~~ Done 2026-12-22 (see Log). Staff take a picture and see the 5 closest products with photo, price and stock, then tap the product and its size and colour; never added automatically. The image model runs in the browser (Render free has 512 MB) and its licence allows commercial use. Each product photo's fingerprint is made once at upload, with a way to prepare existing photos. Aim: under 2 seconds after the model has loaded. **First** test accuracy on real clothes photos, including similar plain items, and write the results in the Log; **stop and ask the owner** if the right product is not in the top 5 at least 9 times out of 10.
18. ~~**Low-stock alerts by email**~~ Done 2026-12-22 (see Log). The dashboard already lists low stock. Add an email to the addresses in Email settings when a sale takes an item to its low-stock level or to zero: once per item until it is restocked, with an on/off switch in Email settings. Let managers edit each item's low-stock level.

## Later (deferred on purpose; do not start these until the owner asks)

- Nepali: server error messages, emails and the printed POS receipt are still English only. The owner should read the Nepali wording in `kanung-frontend/src/i18n/ne.ts` and correct any word that sounds wrong.

- After the free trial: a real domain, moving to the owner's paid hosting if they prefer it, and the handover guide (Task 14).
- More login hardening: login limit stored in the database (needed if the hosting runs several processes), the type-check of browser test files, the "admin resets to the same password" edge case.
- More browser tests and wider test coverage; production-only `npm audit` in CI.
- Go-live checklist (`TRUST_PROXY`, secrets, HTTPS cookies, backups, uploads folder outside the app, the order-expiry timer as a scheduled job if the hosting runs several processes).
- Products: remove a saved size or colour, per-variant prices, edit codes, drag-and-drop photo order, delete unused photo files.
- Storefront: filters by size/colour/price, sorting, a colour field per variant (swatches use a fixed list of colour names), skip the sign-in check on public pages.
- Orders: cancelling after confirm (stock back in), order emails/SMS, paging the orders list, delivery charges.
- POS: payment-method switches in settings, discounts, returns, reprinting an old receipt, a sales list.
- Stock: stock-count corrections (adjustments) for managers, edit a variant's low-stock level, history filters.
- Appearance: deleting a saved theme, several banner images, favicon, several schedules for the same theme.
- Reports: split by payment method, a date-range picker, CSV export, a daily cash-drawer summary per cashier.
- Layout editor, barcode label printing, returns and exchanges at the counter.
- Upgrading past Prisma 6.19 (Prisma 7 now becomes possible with MySQL).
- Layout editor with drag-and-drop and many section types.

## Log

Short entries only (see working rules). Earlier detail is in `docs/progress-log-archive.md`.

### 2026-12-12
- Project planner: switched the project to lean, UI-first mode at the owner's request. Moved the long history, answered questions and old next steps to `docs/progress-log-archive.md` (nothing deleted). New next steps: admin products, storefront, stock screen, POS, COD checkout, bank transfer, basic theme editor.
- Step 1 done: login work stopped; `qa-report.md` committed as it was (QA passed, two small Staff-page bugs left open).
- **Step 2 done: Admin products at http://localhost:5173/admin/products** (menu "Products", for admins and managers).
  - List with photo, code, category, price and stock; search by name, code or SKU; "Show archived".
  - "Add product" and edit on one form: name (warns when the name already exists, with links), category, brand, description, price, cost, photos (upload, make main, remove; saved in `kanung-backend/uploads/`), sizes and colours that build the variant grid with opening stock, visibility, and Archive.
  - Product code (`KAN-000007`) and SKUs (`KAN-000007-M-MAR`) are made automatically. Opening stock is saved as a stock movement.
  - Skipped (noted under Later): removing a saved size/colour, per-variant prices, editing codes, drag-and-drop photo order.
  - Checked: 228 tests pass (7 new); clicked through once on a throwaway copy; `/unslop` fixed wrapping and a squashed photo on phones.
  - Owner: nothing to do. Optional `UPLOAD_DIR` in `kanung-backend/.env` (defaults to `uploads`).
- **Step 3 done: Storefront at http://localhost:5173** (home), `/products` (all, with Women/Men/Kids and sub-categories, plus search) and `/products/<slug>` (product page). No sign-in needed.
  - Home: headline, "Shop by category", "New in". Product page: photos, colour and size pickers, price, "Only N left" / "Out of stock" from live stock, description, product code. Only products "On the website" show.
  - Look: navy, warm paper background and a terracotta accent, with serif headings, taken from the seeded default theme. These are CSS variables in `kanung-frontend/src/index.css`, ready for the theme editor.
  - Until a product has photos, its card shows its colours as a pile of folded cloth, so nothing looks empty. Add real photos in Admin products and they replace it.
  - Also fixed: the admin category list showed "T-Shirts" twice; it now reads "Men › T-Shirts" and "Kids › T-Shirts".
  - Skipped: "Add to cart" (step 6), size/colour/price filters and sorting, theme loaded from the database (step 8).
  - Checked: 230 tests pass (2 new), browser smoke test passes; looked at every page on desktop and phone; `/unslop` centred the cloth pile, let product names wrap on phones and removed repeated labels.
- **Step 4 done: Stock screen at http://localhost:5173/admin/stock** (menu "Stock", for admins, managers and staff), plus **Low stock on the dashboard** (http://localhost:5173/admin).
  - Search by product name, code or SKU, pick the item, then "Stock in" (delivery, purchase, customer return) or "Stock out" (damaged) with a quantity and an optional note.
  - Taking out more than is free is refused ("Only 5 can be taken out."). Every change is saved as a movement with who did it.
  - History below: recent changes, or the chosen item's own history. The dashboard lists items at or below their low-stock level, each with a "Record stock" link.
  - Skipped: stock counts and corrections (adjustments) for managers, editing the low-stock level, filters on history.
  - Checked: 233 tests pass (3 new); clicked through once on a throwaway copy; `/unslop` found nothing to change.
- **Step 5 done: POS at http://localhost:5173/admin/pos** (menu "POS", for admins, managers and cashiers).
  - Scan a barcode or type a SKU and press Enter to add it, or search by name and click. Change quantity with − / +, remove lines; it will not go past the stock that is free.
  - Pick how the customer paid (Cash, Card, Wallet / QR, Bank transfer), optional customer name and phone, then "Complete sale": stock goes out at once and the sale is saved as a paid in-store order (`POS-000001`).
  - The receipt shows store name, receipt number, date, cashier, items, total and payment; "Print receipt" prints only the receipt.
  - Skipped: discounts, returns, reprinting old receipts, payment switches in settings (see Open questions).
  - Checked: 236 tests pass (3 new); clicked through a sale once on a throwaway copy, phone width too; `/unslop` lined the page up with the menu.
- **Step 6 done: Cart and Cash on Delivery checkout** on the shop, plus **Orders at http://localhost:5173/admin/orders** (menu "Orders", for admins and managers).
  - Shop: pick a size, "Add to cart"; "Cart (n)" in the header; http://localhost:5173/cart to change quantities; http://localhost:5173/checkout asks name, phone, email (optional), address and city, then shows the order number (`ORD-000001`). The cart is kept in the browser.
  - Placing an order holds its stock at once (customers can't buy what is held). Prices are checked again on the server.
  - Admin: tabs New / Confirmed / Shipped / Delivered / Cancelled / All, search by order number, name or phone. On an order: "Confirm order" (stock goes out), "Mark as shipped", "Delivered, cash collected" (marked paid), or "Cancel order" while new (held stock goes back).
  - Skipped (noted under Later): customer order-tracking page, cancel after confirm, emails/SMS, delivery charges. Bank transfer is step 7.
  - Checked: 239 tests pass (3 new), browser smoke test passes; clicked through shop to delivered once on a throwaway copy, phone width too; `/unslop` aligned the order-placed page and lightened the order heading.
- **Step 7 done: Bank transfer** at checkout, and **Payments at http://localhost:5173/admin/payments** (menu "Payments", for admins and cashiers).
  - Checkout offers "Cash on delivery" or "Bank transfer". After a bank transfer order the customer sees the bank details, the amount, the order number to put in the remarks and a pay-by time, then uploads a screenshot and the transaction reference.
  - The order page `/order/<number>` doubles as order tracking: open it any time and enter the phone used at checkout to see the status.
  - Cashier: each transfer with its screenshot, amount, reference and customer; "Approve" confirms the order and takes the stock out, "Reject" cancels it and puts the stock back. Orders also show the proof and who verified it.
  - A timer (every 5 minutes) cancels online orders whose hold ran out (see Open questions).
  - Skipped: re-upload after a rejection, payment emails/SMS. Owner: bank details come from the store settings (step 8 adds a screen for them).
  - Checked: 241 tests pass (2 new), browser smoke test passes (its time limit raised to 60s; a cold start took 27s); clicked through checkout, proof, tracking and approval once on a throwaway copy; `/unslop` made "Keep shopping" a quiet button.
- **Step 8 done: Appearance at http://localhost:5173/admin/appearance** (menu "Appearance", admins only).
  - Colours (main, accent, background, text), heading and body fonts, logo, home page banner, an announcement line across the top of the shop, store name/phone/address and bank details. A live preview shows the shop as you change things; "Save" applies it to the shop.
  - Panel, line and grey-text shades are worked out from the four colours, so any choice stays consistent. The shop remembers the last look in the browser, so returning visitors don't see a colour change on load.
  - Skipped (noted under Later): occasion themes with dates, several banners, editing home page text and sections, favicon.
  - Owner: fill in **Bank details** here before taking bank transfers.
  - Checked: 243 tests pass (2 new), browser smoke test passes; changed colours, font, banner, announcement and bank details once on a throwaway copy and saw them on the shop (desktop and phone); `/unslop` removed the colour change on reload.
- **Steps 1–8 are done. Next: review with the owner** (see "Next steps"), before reports, layout editor, occasion themes and the MySQL move.

### 2026-12-13
- Owner reviewed steps 1–8: nothing to fix. Next: reports and low-stock on the dashboard, a short `/boss` plan for the MySQL move, then the move itself.
- **Step 9 done: Reports at http://localhost:5173/admin/reports** (menu "Reports", for admins and managers). Low stock was already on the dashboard (step 4); nothing more needed there.
  - Sales today/this week/this month, online vs in-store (counted once money is confirmed: in-store at once, COD on delivery, bank transfer once verified). Top-selling products this month by quantity, with revenue. Stock value at cost, low-stock and out-of-stock counts (from the same stock screen), and bank transfers awaiting verification, each linking to its screen.
  - Skipped (noted under Later): split by payment method, date-range picker, CSV export, a daily cash-drawer summary per cashier.
  - Checked: 245 tests pass (2 new); lint and `tsc` clean; clicked through once on a throwaway copy (desktop and phone) with a seeded sale and a delivered order; no `/unslop` changes needed, it already matches the admin screens.
- **MySQL move, short plan written**: `.boss/mysql-move/plan.md` (written inline, not through the Boss pipeline, per the working rules). Schema and code changes needed, what is deferred (hosting cutover, a dev-data copy script, a Prisma upgrade), and the risks. Next: the move itself.
- **MySQL move done (Task 13's schema part)**, per the plan: `schema.prisma` now targets MySQL (`cuid()` ids, `prisma/migrations/` committed instead of `db push`); `prisma/indexes.ts` removed (its Mongo backfills and the barcode workaround no longer apply — `barcode` is now a plain `@unique`); `transaction.ts` dropped its Mongo-only malformed-id shortcut. The local MySQL and the test suite's throwaway one both run in Docker (`mysql:8`); `SETUP_GUIDE.md`, `README.md`, `.env.example` and CI updated to match.
  - Owner: Docker Desktop is now needed (for the test suite, `npm run e2e`, and the local database itself — see the updated `SETUP_GUIDE.md` step 2). I started a local MySQL container (`kanung-mysql`, port 3306, password `password` to match `.env.example`) and seeded it; **your `.env`'s `DATABASE_URL` still points at MongoDB and needs updating to `mysql://root:password@localhost:3306/kanung`** before `npm run dev` works without my override. I did not open or edit `.env`. Your old MongoDB data was not touched or copied (no real customer data existed yet, so nothing was lost); the seed script recreates the same sample data on MySQL.
  - Skipped (noted under Later): pointing the real hosting account at MySQL (no hosting access), a dev-data copy script (not needed, nothing to carry over), upgrading past Prisma 6.19.
  - Checked: 243 tests pass against real MySQL in Docker (2 fewer than before — the two Mongo-backfill tests no longer apply); lint, `tsc` and the production build are clean; the browser smoke test passes; clicked through the shop, login, products and reports on the real dev app now running on MySQL.
- **Owner moved `.env` to MySQL themselves** (recreated `kanung-mysql`, set `DATABASE_URL`). Ran `db:push` (no pending migrations — already applied) and `npm run seed` against it, started `npm run dev`, then clicked through the main paths once: shop → product detail → add to cart → COD checkout (order placed, appears in Admin orders), admin login (with the forced password change), Products list, Stock, a POS cash sale (receipt, stock reduced), and Orders. Everything worked; no code changes were needed.
  - To test login I reseeded twice more with throwaway admin credentials (`seed` always wipes and rebuilds, same as before); the last reseed used no override, so the database matches your `.env` again, but this did clear all orders made in between, including a COD order placed under the name "Nab" from Pokhara that I did not create — if that was your own test, it's gone and would need to be redone.
- **Project planner review (2026-12-13):** CI is green on the last commit (run #56). All planned screens and the MySQL move are in. One concern: a reseed deleted an order the owner had placed, so the new first step is a seed safeguard. New next steps: seed safeguard, occasion themes, simple home page editor, owner review, then hosting and go-live.
- **Next step 1 done: seed safeguard.** `npm run seed` now refuses if the database already has any order, or any stock movement that isn't one of the seed's own opening-stock entries, and says how many it would delete. Run with `--force` (or `SEED_FORCE=1`) to seed anyway. The test database still wipes freely; only the `npm run seed` command checks first.
  - Found while testing it: a real stock movement often has no note at all, and SQL treats "not equal" as neither true nor false against a blank note, so the first version of the check silently missed it. Fixed and covered by a test.
  - Checked: 244 tests pass (1 new); lint clean.
- **Next step 2 done: occasion themes, under Appearance.** Named "tabs" at the top switch which theme you are editing: pick "Default", an existing occasion theme, or type a name and "+ Add theme" to copy the one you're on. Each non-default theme has "When should this show": Off, On now, or Scheduled (start and end date, inclusive). A schedule always wins over "On now"; only one theme is live at a time; the dashboard shows "Current look: <name>".
  - Skipped (noted under Later): deleting a saved theme, several banner images, favicon, several schedules for the same theme.
  - Checked: 247 tests pass (3 new); lint and `tsc` clean; clicked through once on a throwaway admin account on the real dev app (create, colour change, activate, schedule, shop and dashboard both updated correctly), then removed the test themes and account, leaving your real Default theme live again.
- **Next step 3 done: a simple home page editor, under Appearance.** Each theme has a "Home page" list of its three sections (Hero, Shop by category, New in) with a checkbox to show or hide one and up/down buttons to reorder them; the Hero row also has Headline and Subtext fields. The home page now reads this instead of always showing all three in a fixed order.
  - Checked: 249 tests pass (2 new); lint, `tsc` and the production build are clean; clicked through on a throwaway admin account (hid a section, reordered the rest, changed the headline, saved, confirmed the shop updated to match). This time there was no separate test theme to use, so the edits landed on your real Default theme; I restored its original headline, subtext, section order and visibility right after, and confirmed its colours, fonts, banner and announcement were untouched throughout.
- **Steps 1–3 of this plan are done. Ready for your review.** Please click through the shop and back office and list anything you want changed; no new feature work will start before that list (see "Next steps").

### 2026-12-19
- **Planning pass, no code changed.** Read the whole repo and this log; CI was green on the last commit and nothing had changed since 2026-12-13. Wrote `.boss/next-steps/plan.md` (short `/boss` plan, inline) and rewrote "Next steps" from it.
  - `/unslop` audit (code and on-screen text, no screenshots): no real slop. Two small findings went into Next step 2: the placeholder dashboard for cashiers, and two unused files.
  - Found while planning: payment-proof screenshots sit in the public `/uploads` folder (anyone with the link can open one). Added as Next step 3.
  - Owner: Docker Desktop was not running, so the app could not start. Start it before the review.
- Owner: not deploying now. Moved hosting, `DEPLOY.md`, deploy and handover to "Later"; removed the hosting question. Next steps are now the review, the cashier dashboard cleanup, and keeping payment proofs private.
- **Next step 2 done: dashboard cleanup.** At http://localhost:5173/admin, cashiers (and admins) now see "Bank transfers": how many are waiting to be checked, with an "Open Payments" link, instead of "Use the menu above to get started". Stock roles still see Low stock. Deleted the unused `ComingSoonPage.tsx`, `ApiStatus.tsx` and the empty route loop in `App.tsx`.
  - Checked: lint, `tsc` and the build are clean; signed in as a throwaway cashier (removed afterwards) at desktop and phone width. Your database had no transfers waiting, so only the "none waiting" line was seen on screen; the count-and-link line was checked in the code only.
  - Owner: Docker Desktop is now running and the app is up at http://localhost:5173, ready for your review (Next step 1).
- Owner asked for sale alerts to the admin (paid or not), reset password, forgot password and role-based login. Added as Next steps 4–6. Reset password and role-based login already exist (step 6); two questions under "Open questions". Also fixed two stale lines in this log (payment proofs were still listed under go-live).
- Owner asked for: an email on every sale, a daily summary email (sales, cost, profit), profit shown when adding a product and in reports with today's sales total, customer accounts on the shop, a better-looking UI with shared components, and an automatic product showcase like the shoe-showcase repo. Added as Next steps 4–10 (step 4 now includes email). The role-based login question is answered (customer accounts, step 8); three questions under "Open questions" (sending email address, summary time, paid 3D service).
- Owner answered the email questions: free Gmail app password, sender `kanung0@gmail.com`, an email for every sale plus a daily sales-and-profit summary after 8 PM, and no hard-coded keys or passwords. Added "Email setup" under Next steps; summary set to 8 PM; one small question left (where admin emails go).
- Owner: the summary time and who receives the emails should be changeable from the admin dashboard. Added an "Email" settings section to the plan (receiving addresses, on/off switches, summary time, test email); only the Gmail login stays in `.env`. Receiving address defaults to `kanung0@gmail.com`; question removed.
- Owner confirmed: emails are sent from `kanung0@gmail.com` to the address(es) the admin sets on the Email settings page. No default receiving address; the dashboard asks for one until it is set.
- **Next step 3 done: payment proofs are private.** Owner asked to go ahead with steps 3 onward in order. Customers' bank-transfer screenshots now go to `kanung-backend/payment-proofs/` (set by `PROOF_DIR` in `.env`, default shown in `.env.example`), which is not served publicly. They open only for signed-in admins, managers and cashiers; Payments and the order page show them as before.
  - Your one existing proof was moved from the public `uploads/` folder to the private one; its old public link no longer works.
  - Checked: 249 tests pass (the bank-transfer test now also checks: signed out is refused, stock staff are refused, the old public link is gone); lint and `tsc` clean; opened the proof on its order page as a throwaway manager (removed afterwards).
- **Next step 4 done: sale alerts and emails.** A bell in the back-office header shows unread alerts. There is one alert per new online order, proof sent, transfer approved or rejected, COD collected and POS sale, each with order number, customer, total, items and Paid / Not paid yet. Admins see all of them, managers see order alerts, cashiers see payment alerts. New page **Email** at http://localhost:5173/admin/email (admins only): receiving addresses (up to 5), a sale-email switch and "Send a test email". Short plan: `.boss/sale-alerts-email/plan.md`.
  - Owner: to get real emails, add `SMTP_USER` and `SMTP_PASS` (a Gmail app password) to `kanung-backend/.env` (steps in `SETUP_GUIDE.md`), restart, then set an address on the Email page. Until then emails are printed in the server console.
  - Checked: 252 tests pass (3 new); lint, `tsc` and build clean. Clicked through on a throwaway copy: an order raised the bell to 1, opening it cleared it, the test email was printed, and the dashboard reminder went away. `/unslop` kept the list on screen on phones and made the test-email message say what is missing.
- **Next step 5 done: forgot password for staff.** "Forgot password?" on http://localhost:5173/admin/login: the person enters their email and gets a link that works once and for 1 hour. The link opens "Choose a new password" (8–128 characters), and saving it signs them out everywhere. The answer is the same whether or not the email is a staff account, and requests are limited to 5 per 15 minutes per network. No new table: the link stops working once the password changes.
  - Owner: emails need the Gmail login from step 4; until then the reset link is printed in the server console.
  - Checked: 255 tests pass (3 new: the full reset, unknown and disabled emails, and expired, tampered or reused links); lint, `tsc` and build clean. Clicked through on a throwaway copy at phone width, from the link to signing in with the new password. `/unslop` removed a repeated "ask for a new one".
- **Next step 6 done: cost and profit.** The product form shows "Profit Rs X per item (Y%)" as you type the price and cost, or a loss in red. Each sold item now keeps its cost at the time of sale (new `unitCost` column, already added to your database), so later cost changes don't rewrite old profit. Reports show items sold, cost and profit for today, this week and this month. The dashboard has "Sales today" for admins and managers. Items sold without a cost are left out and named ("Cost missing for 2 items") instead of counted as pure profit.
  - Sales before today have no saved cost, so they show as "cost missing" in this week's and this month's profit.
  - Checked: 255 tests pass (the reports test now also checks cost, profit, a later cost change and a sale with no cost); lint, `tsc` and build clean. Clicked through on a throwaway copy: a POS sale of 3 × Rs 999 at cost Rs 520 showed cost Rs 1,560 and profit Rs 1,437 on the dashboard and in Reports. `/unslop` found nothing to change.
- **Next step 7 done: daily summary email.** The Email page has a "Daily summary" switch and a time (Nepal time, default 8 PM). Once a day, after that time, the addresses on the Email page get today's total, online vs in-store, items sold, cost, profit, top products and transfers waiting. The server checks every minute and saves the date it sent, so a restart never sends it twice. If the app is off at 8 PM, it goes out when the app next runs that day.
  - Owner: same Gmail setup as step 4; until then the summary is printed in the server console.
  - Also fixed: test databases left behind by stopped QA servers slowed Docker until a new one missed its 60-second start limit. I removed the leftovers and raised the limit to 120 seconds.
  - Checked: 258 tests pass (3 new: Nepal time, once a day after the set time even with two checks at once, switched off); lint, `tsc` and build clean. On a throwaway copy, saved a time on the Email page (desktop and phone) and ran the check twice: the summary was printed once. `/unslop` narrowed the time field.

### 2026-12-20
- Owner added the Gmail login to `kanung-backend/.env`; Gmail accepted it, so sale emails, the daily summary and password resets now really send. The admin's email `admin@kanung.local` is not a real inbox: change it on the Staff page so "Forgot password?" can reach you.
- **Designed emails (owner asked for a good receipt and summary).** Each sale email is now a receipt:
  - store name, what happened, a Paid / Not paid yet / Rejected badge, receipt number and Nepal time;
  - the items with size, colour, SKU, quantity, price and amount, then the total;
  - details (in store or online, payment, customer, delivery address, cashier) and an "Open the order" button.
  The daily summary shows the day's total big, six figures (online, in store, items, cost, profit, transfers to check), top products and an "Open Reports" button. Both keep a plain-text version for email apps that can't show HTML. Customer-typed text is escaped.
  - Fixed: the test suite read the new Gmail login from `.env` and really sent its test email to two fake `example.com` addresses (twice). Tests can no longer send email. Owner: you may see a few "delivery failed" bounces in that Gmail; delete them.
  - Checked: 260 tests pass (2 new: receipt content in Nepal time, and escaping); lint and `tsc` clean. Viewed the online-order receipt, in-store receipt and today's summary at desktop and phone width. `/unslop` kept the badge on one line and spaced the summary tiles.
- Owner asked for Nepali and English in the nav bar. Added as Next step 12 (language switch on shop and back office, fixed text from two word lists, admin-typed text unchanged), to be built after the UI upgrade (step 9).
- **Step 8 short plan written:** `.boss/customer-accounts/plan.md`. Customers get their own account table and cookie, separate from staff. Pages: sign up, sign in, My account (orders and saved address), forgot password. Checkout fills from the saved address, and guest checkout stays. Skipped for later: linking old guest orders, email verification.
- **Next step 8 done: customer accounts on the shop.** A "Sign in" link in the shop header (it reads "Account" once signed in) leads to sign in, create an account, and forgot password.
  - **My account** at http://localhost:5173/account lists the customer's orders (each opens its tracking page without asking for the phone again) and a saved delivery address.
  - **Checkout** fills in the saved details. Guests see "Have an account? Sign in", which returns them to checkout. Buying without an account works as before.
  - Customers are a separate table with their own cookie (30 days), so a customer can never reach the back office, and a staff sign-in never counts as a customer. An order is linked to an account only through the customer's own cookie.
  - Also fixed: the throwaway test server read the Gmail login from `.env` (Prisma loads it by itself) and really sent 2 reset emails to fake `example.com` addresses; it now blanks the login first. Password rule messages now read "Use at least 8 characters" instead of the default technical text.
  - Owner: nothing to set up; the Gmail login already sends the reset emails.
  - Checked: 264 tests pass (4 new), browser smoke test passes; lint, `tsc` and build clean. Clicked through on a throwaway copy (desktop and phone): guest checkout prompt, sign up from checkout, prefilled checkout, saved address, order in My account, sign out, forgot password, reset and sign in. `/unslop`: nothing else to change.
- **Step 9 short plan written:** `.boss/ui-upgrade/plan.md`. One set of shared components (buttons, cards, page headers, form fields, notices, badges, empty states, tables) that works in both the shop (theme colours) and the back office (neutral colours), used on every screen, then a design check of each screen at desktop and phone width. Same pages and words.
- **Next step 9 done: one look across the shop and the back office.** Shared buttons, cards, page headers, form fields, notices, status badges, empty states and tables in `kanung-frontend/src/components/ui.tsx`, now used on every screen.
  - The shop keeps following the theme colours from Appearance; the back office uses the same components in quiet greys. Order and product statuses show as coloured badges (New, Delivered, Cancelled, On the website, Draft).
  - Back-office pages now line up with the menu bar and use one width; tables scroll sideways on phones, and the phone header no longer squeezes the staff name in.
  - Design check: screenshots of all 26 screens at desktop (1280) and phone (390) width on a throwaway copy. Fixed what it found: back-office headings showed in the shop's serif font, missing spaces in "Have an account? Sign in" and "New here? Create an account" (an editing slip of mine), product stock and status cut off on phones, cramped shop menu on phones.
  - Not done (per the plan): tabs, dialogs and toasts as new components, dark mode.
  - Owner: nothing to set up. Every visible word and button name is the same as before.
  - Checked: lint, `tsc` and build clean; browser smoke test passes (it failed once right after I stopped my screenshot copy, then passed 3 times in a row). Backend untouched.
- Owner wants a free deployment now so the customer can try the shop for 1 month. Planned it as Next step 13 (plan only, nothing deployed): one Oracle Cloud Always Free machine with Node, MySQL, Caddy for HTTPS and a free DuckDNS address, because it keeps uploads, the 8 PM summary and Gmail sending working. Render was ruled out (sleeps, wipes uploads, blocks Gmail's ports) and so was Aiven's free MySQL (shuts down 21 December 2026). Removed the "deployment deferred" note.
- Owner asked to move the English / Nepali switch (step 12) ahead of the UI upgrade. Step 9 was already done (`1da4d2b`), so step 12 is now marked as next, before step 10.
- **Step 12 short plan written:** `.boss/language-switch/plan.md`. English text in the code is the key and a Nepali word list (`ne.ts`) translates it; a check in `npm run lint` fails if any screen text has no Nepali. Server error messages, emails and Nepali digits are left for later.
- **Step 12 done, English / Nepali switch** (`2a78fe5` to `a02f743`): "English | नेपाली" in the shop menu bar, the back-office header and the sign-in pages, remembered in the browser; English by default.
  - Every screen's fixed text goes through one word list (`src/i18n/ne.ts`, 497 entries). `npm run lint` fails if a screen text has no Nepali. Product names, prices ("Rs") and text typed under Appearance show as typed.
  - Design check in Nepali on a throwaway copy, all screens at 1280 and 390 width. Fixed: the back-office header made every page scroll sideways on phones; the low-stock SKU column is hidden on phones; "Items" on POS and the sign-in wait message were still English.
  - Not translated (as planned): server error messages, emails, the printed POS receipt.
  - Checked: lint, `tsc` clean; browser smoke test passes. Backend untouched.
  - **Step 12 is ready for the owner's review.** Next in order: step 10, product showcase.
- **Step 10a short plan written:** `.boss/product-showcase/plan.md`. Background removal with IS-Net (`isnet-general-use`, Apache-2.0) run on our own server through onnxruntime-node and sharp; original photo kept, a per-photo switch to use it instead; no 3D (10b).
- **Owner: deploy now with the free method.** Next step 13, parts A and B done (C onwards need the owner's Oracle and DuckDNS accounts):
  - The Node app now serves the built website when `WEB_DIR` is set, so shop, admin and API share one address; a production build with no `VITE_API_URL` calls the API on the same address. Root `npm start` added.
  - Already in place and checked: `Secure` cookies in production, `JWT_SECRET` must be 32+ characters and not the placeholder, payment proofs private, photo and proof folders set by `.env`.
  - `DEPLOY.md`: step by step from the Oracle and DuckDNS sign-up to a live HTTPS shop, with a check list, nightly database backup (7 days) and weekly photo backup (4 weeks), and how to update. Files in `deploy/`: Caddy (HTTPS), pm2 (keeps the app running) and the backup script. No secrets in any file; they are typed on the server.
  - Checked: 62 unit tests pass (3 new: page addresses get the site, asset files are served, unknown API addresses still get the JSON 404); lint, `tsc` and build clean; ran the built site in production mode against the local database for 25 seconds: health, shop pages and the products API all answered on one port.
  - Owner: create the Oracle Cloud and DuckDNS accounts (`DEPLOY.md` steps 1 and 2).
- Owner has no card, so the Oracle plan is on hold (it needs one to sign up). Researched no-card options and replanned Next step 13 (plan only, no code changed, no accounts): Render free for the app, TiDB Cloud Starter for the database, Cloudinary for photos and proofs, a Google Apps Script in the shop's Gmail to send email over HTTPS (Render's free plan blocks Gmail's ports), and cron-job.org to keep the app awake so the 8 PM summary runs. Limits and the showcase memory risk are listed with the plan.
- **Owner: go with the free no-card plan.** Next step 13, parts C and D done; part E (the five accounts) is the owner's:
  - Photos, payment proofs and showcase cut-outs go through one storage layer (`src/lib/storage.ts`): Cloudinary when `CLOUDINARY_URL` is set, the local folders otherwise. Proofs are private on Cloudinary; staff open them through the same staff-only `/api/proofs/...` address, which redirects to a signed link. No new package (Cloudinary's web API is called directly).
  - Email goes through the Apps Script in the shop's Gmail (`deploy/mail-relay.gs`) when `MAIL_RELAY_URL` and `MAIL_RELAY_SECRET` are set, Gmail's app password otherwise, and is printed in the console without either. The Email page counts the relay as "connected".
  - `render.yaml` (build, start with migrations, health check; secrets asked for by Render, `JWT_SECRET` generated). TiDB needs no code change, only `?sslaccept=strict` in `DATABASE_URL`.
  - `DEPLOY-FREE.md`: each sign-up click by click, the Apps Script steps, the first admin seeded from the owner's PC (Render's free plan has no command line), cron-job.org every 10 minutes, the live check list, a weekly backup from the PC with Docker, updates by pushing to GitHub.
  - Moving to cPanel or a VPS later: leave the three new settings empty and set the Gmail app password; no code change.
  - Showcase on Render: the 180 MB background-removal model is not downloaded there (and wouldn't fit in 512 MB), so photos upload without a cut-out and the shop shows the original photo. Cut-outs need a bigger host or a browser-side cut-out later.
  - Not tested against the real services (no accounts yet): the Cloudinary signed link for proofs and the TiDB migrations are checked during the live check list (step 7 of the guide). Checked: 71 unit tests pass (7 new: Cloudinary signature matches Cloudinary's published example, private proof upload, photo address, signed proof link, relay request and relay failure); order, product and alert database tests pass; lint and `tsc` clean.
- **Live on the free plan (owner, 2026-12-20).** Part E done: TiDB Starter (Singapore, $0 limit), Cloudinary, the Apps Script relay, the Render Blueprint and cron-job.org every 10 minutes. Live at https://kanung.onrender.com; `/api/health` shows the database connected and the shop lists the seeded products. Notes: the first deploy failed because `DATABASE_URL` still ended in `/sys` (Prisma P3004), fixed by using `/kanung`. The Apps Script runs in the owner's own Gmail for now (kanung0@gmail.com would not open Apps Script with several accounts signed in), so emails come from that address until the script is moved; no code change needed to move it. Next: part F, the live check list in `DEPLOY-FREE.md` step 7.
- **Fix (2026-12-20): logo and banner on Cloudinary.** On the live site the Appearance page refused an uploaded logo ("Upload the image again"): its check only allowed `/uploads/...` addresses. It now also allows this shop's own Cloudinary photo addresses (`STORED_IMAGE_URL` in `src/lib/storage.ts`), still nothing from other sites. 72 unit tests pass (1 new), `tsc` and eslint clean. Also found while testing: a Cloudinary "Invalid Signature" means the API secret in `CLOUDINARY_URL` is wrong; the owner re-copied it.
- **Step 10a done, automatic product showcase** (`2d9e165`, `8ab6ae9`, and this commit):
  - When the admin adds a product photo, the server removes its background with IS-Net (`isnet-general-use`, Apache-2.0; onnxruntime-node MIT, sharp Apache-2.0) and picks the item's main colour. The original is kept. The cut-out is a WebP (about 60–90 KB).
  - The shop shows it on a stage tinted with that colour, with a soft floor shadow and a small tilt that follows the mouse, a finger or the phone's tilt (still for reduced motion). Used on the product page and on every product card (home "New in" and the list pages, so they match).
  - Product form: each photo shows its cut-out, with a "Use the original photo" box. Photos without a cut-out show as before. New text is in the Nepali list.
  - Model: `npm run models -w kanung-backend` downloads it (180 MB, not in git; added to `SETUP_GUIDE.md` and `DEPLOY.md`). Without it, uploads work and just have no cut-out (tests, CI and Render run this way).
  - Measured on this PC: about 6 s a photo and about 1 GB of memory while the model is loaded; the first photo after a start takes 30–60 s while the model loads. Fits the Oracle machine, **not Render's free 512 MB**: on the free trial the showcase stays off.
  - Design check on a throwaway copy with real photos (shoe, T-shirt), desktop and phone. Checked: 271 backend tests (3 new), lint, `tsc`, build, smoke test.
  - Not done: 10b (paid 3D); old photos are not processed again (re-upload to get a cut-out). A model photo of a person keeps the person (the model cuts out everything in front); flat product photos work best, and the box turns it off.
  - **Step 10a is ready for the owner's review.**

### 2026-12-21
- **Step 14 built, eSewa and Khalti payments** (plan: `.boss/online-payments/plan.md`). **One check is still open: a real try of each in the providers' test mode.**
  - Shop: checkout offers eSewa and Khalti when their keys are set, sends the customer to pay, and the order page then shows "Paid and confirmed". An unfinished payment shows "Pay again" with the date the hold ends. English and Nepali.
  - Back office: nobody approves these orders. The order page lists each try with its reference; the bell and email say "Online payment received", or "Payment needs a check" when money doesn't fit the order.
  - The live shop looks the same until keys are set. The database change only adds; it was tried on a throwaway TiDB first.
  - Not tried: `rc.esewa.com.np`, `rc-epay.esewa.com.np` and `dev.khalti.com` did not answer from this PC all session. A stand-in giving the documented answers was used for the click-through instead (paid, closed page, cancelled, unclear, wrong amount), so the eSewa signature and Khalti key are unproven.
  - Owner: follow "eSewa and Khalti" in `DEPLOY-FREE.md`: test keys first (one try of each), then merchant accounts and live keys.
  - Checked: 288 backend tests (9 new), lint, `tsc`, build, smoke test. Left for later: refunds from the back office, changing the payment method of a placed order.
- **Owner dropped eSewa and Khalti:** the shop takes only bank transfer, Fonepay and cash. The open test-mode try above is cancelled. New steps 19 (remove it), 20 (Fonepay QR, bank transfer, cash) and 21 (bulk import) come before step 15. Plan only, no code changed.
- **Step 19 done, eSewa and Khalti removed.** Checkout offers Cash on delivery and Bank transfer again; the back office, bell, emails, Nepali words, settings and guides no longer mention them. The code is the same as before step 14.
  - Two pushes, as asked: the code first (`c1a6a26`), then, once that was live, a new migration that drops `onlinepayments` and the unused values. The old migration file is untouched.
  - No order used them: the live shop had no keys, so it refused such orders, and the local database had none. The migration also changes the orders first, so it stops before dropping anything if one exists (tried on a throwaway TiDB, with and without such an order).
  - Checked: 279 backend tests, lint, `tsc`, build, smoke test; checkout and order page at 1280 and 390 width.
  - Owner: delete `PAYMENTS_MODE`, `ESEWA_PRODUCT_CODE`, `ESEWA_SECRET_KEY` and `KHALTI_SECRET_KEY` in Render's Environment page if they are listed.
- **Step 20 done, Fonepay QR, bank transfer and cash** (plan: `.boss/fonepay-qr/plan.md`).
  - Appearance has a "Fonepay" part under Bank details: upload, replace or remove the shop's QR. Checkout offers Fonepay only while one is saved.
  - The order page shows the QR large, "Save QR", the exact amount and the order number for the remarks, then the same screenshot form as bank transfer. Payments shows which way was used and warns that a screenshot can be faked.
  - Cash works as before. Fixed on the way: a delivered bank-transfer order offered "Delivered, cash collected"; only cash orders say that now, others say "Mark as delivered".
  - POS offers Cash, Fonepay and Bank transfer; old Card and Wallet / QR sales still show their name. Bell and email titles now say "Payment proof sent / approved / rejected" for both ways.
  - Owner: upload your real Fonepay QR in Appearance, scan it from the order page and pay a small amount once. Only a made-up picture was tested here.
  - Checked: 280 backend tests (1 new), migrations on a throwaway TiDB, lint, `tsc`, build, smoke test; the whole path clicked through at 1280 and 390 width, English and Nepali.
- **Step 21 done, bulk import of products** (plan: `.boss/bulk-import/plan.md`).
  - Products has "Import products" (admins and managers): download the Excel template, choose the filled sheet (.xlsx or .csv) and a folder of photos. Every mistake is listed by row; missing categories can be created there. Nothing is saved until "Add"; items with a mistake are left out whole.
  - Items come in as drafts with opening stock. The same sheet again adds nothing: codes already in the shop are skipped and listed. Big photos are shrunk in the browser and sent one by one; "Try the rest again" sends only what failed.
  - Products also has "Drafts only", tick boxes and "Publish". A size with its own price shows it on the product page.
  - Owner: try 5 to 10 real items first, check them, then import the rest and publish. Save iPhone HEIC photos as JPEG.
  - Not built: changing existing products from a sheet, AI texts. On a PC with the background model each photo takes some seconds longer; Render has no model.
  - Checked: 284 backend and 4 new frontend tests (`npm test` runs them now), lint, `tsc`, build, smoke test; 100 items and 94 photos on a throwaway copy with a dropped connection, a broken photo and the same sheet twice, at 1280 and 390 width, English and Nepali. No database change.
### 2026-12-22

- **Step 15 done, photo cut-outs made in the admin's browser** (plan: `.boss/browser-cutout/plan.md`).
  - Adding photos on a product, and photos sent by Import products, now get their background removed in the admin's own browser, so it works on Render free too. The server no longer does it.
  - Model: the same IS-Net (Apache-2.0, commercial use allowed), as a 46 MB copy on the repository's `bg-model-1` release; the build downloads and checks it. Each browser downloads it once.
  - About 10 to 20 seconds a photo on a PC; phones are slower. If it fails or takes over 2 minutes, the original photo is kept, as before.
  - Owner: on the live shop, add one photo to a product on your PC and one on your phone, and check the cut-out. Only an emulated phone was tested here. Each admin's browser downloads 46 MB from Render the first time.
  - Not built: paid 3D. The old 180 MB model in `kanung-backend/models/` is no longer used and can be deleted.
  - Checked: 282 backend and 8 frontend tests, lint, `tsc`, build, smoke test; product form and import with cut-outs, a blocked model (original kept) and the production build, at 1280 and 390 width, English and Nepali. No database change.
- **Step 16 done, discount codes and sales** (plan: `.boss/discounts/plan.md`).
  - Back office has "Discounts" (admins and managers): codes (percent or rupees, first and last day, optional minimum order and number of uses) and sales on chosen products or categories (a main group covers its subgroups). Each can be changed or switched off.
  - The shop and the till show the old price struck through. Checkout has a "Discount code" box; the server works out every price and discount, and counts a code's use with the order, so its last use cannot be taken twice. Percent discounts are rounded to whole rupees.
  - Receipts, the order page, the admin order page and emails show subtotal and discount; reports take code discounts off profit (sale prices already are).
  - Owner: make a small test code on the live shop, use it once, then switch it off. Codes work online only, not at the till.
  - Not built: codes at the till, giving a use back when an order is cancelled, two codes on one order.
  - Checked: 288 backend tests (6 new) and 8 frontend tests, lint, `tsc`, build, smoke test; the migration (new tables and one new order column, nothing changed) on a throwaway TiDB; codes, sales and checkout clicked through at 1280 and 390 width, English and Nepali.
- **Step 22 done, add stock from the product page** (plan: `.boss/product-stock/plan.md`).
  - Product page (saved products, admins and managers): "Add stock" opens an "Add" box per saved size and colour, a reason and one "Save stock". All lines are saved together as stock-in movements through the stock service, so each shows in stock history; the stock number is never set directly. The new stock shows straight away, and unsaved edits to the product stay.
  - A double click adds once; Enter in a box saves the stock, not the product. Products list has a second "Add product" button below the list.
  - Skipped: taking stock out here (the Stock page does that), and stock for sizes not saved yet (they get opening stock when the product is saved).
  - Checked: 289 backend tests (1 new) and 8 frontend tests, lint, `tsc`, build, smoke test; clicked through at 1280 and 390 width, English and Nepali (double click added 3 once, one history row).
- **Step 17 done, order tracking** (plan: `.boss/order-tracking/plan.md`).
  - The customer's order page shows a step line (placed, confirmed, packed, shipped, delivered) with the time of each step. Orders from before today show their steps from the status, without times. The shop header has "Track order" (order number and phone).
  - Back office: "Mark as packed" comes between confirm and ship (shipping needs it), the step line is on each order, and the list shows "Packed". Payment approval and the unpaid-order timer record their times too. Till sales are unchanged.
  - The customer gets an email at each step when they gave an address. It is sent after the change is saved; a failed email is only logged and never stops the change.
  - Database: five new empty time columns on orders, nothing changed; tried on a throwaway TiDB first and applied locally.
  - Owner: on the live shop, take one test order with your own email through every step and check the emails arrive.
  - Checked: 290 backend tests (1 new) and 10 frontend tests (2 new), lint, `tsc`, build, smoke test; cash on delivery, bank transfer approval, a till sale and an old order without times, clicked through at 1280 and 390 width, English and Nepali.
- **Step 18 done, low-stock alerts by email** (plan: `.boss/low-stock-alerts/plan.md`).
  - When a till sale, or an online order holding stock, leaves an item at or below its low-stock level (zero too), the Email settings addresses get one email for that item: "Low stock" or "Out of stock", with an "Add stock" button. No more for that item until it is restocked above its level; two sales at once still send one.
  - The email goes out after the sale is saved; a failed email is only logged and never stops a sale. With no address saved, nothing is sent or marked.
  - Email settings has an on/off switch (on). Admins and managers set each size's low-stock level on the product page and save with "Save changes".
  - Database: `variants.lowStockAlertedAt` and `sitesettings.lowStockEmailsOn`, both new, nothing changed; tried on a throwaway TiDB first and applied locally.
  - Owner: on the live shop, set one item's level just below its stock, sell one at the till, and check the email arrives.
  - Checked: 293 backend tests (3 new) and 10 frontend tests, lint, `tsc`, build, smoke test; level, till and online emails, restock, clicked through at 1280 and 390 width, English and Nepali.
- **Step 23 done, barcode labels** (plan: `.boss/barcode-labels/plan.md`).
  - "Print labels" on a product's page, and on Products a checkbox on every row with "Print labels for N" (publishing still acts only on chosen drafts). The labels page has one row per size and colour; the number starts at the stock and can be changed (0 to 1000).
  - Each label: shop name, product name, size, colour, price (the size's own or the product's, not a running sale), a Code 128 barcode of the SKU (JsBarcode, MIT) and the SKU as text. A4 sticker sheet (3 × 8, 70 × 37 mm) or 50 × 25 mm, one label per page; only the labels print, at exact size.
  - Barcodes decoded back to the SKU with zxing: A4 labels all read; 50 × 25 mm labels all read at 300 dpi, but at 203 dpi SKUs of 19 characters (like `KAN-000006-4-5Y-WHT`) do not, only shorter ones. Use a 300 dpi label printer, or A4 sheets, for long SKUs.
  - Owner: tell me your sticker sheet size if it is not 3 × 8 of 70 × 37 mm; print one sheet at 100% scale and scan a label with the till's scanner.
  - Checked: 293 backend and 12 frontend tests (2 new), lint, `tsc`, build, smoke test; labels, print to PDF (A4: 2 pages; 50 × 25 mm: 35 pages of 50 × 25 mm), at 1280 and 390 width, English and Nepali.
- **Step 24 done, camera scanning in Point of sale** (plan: `.boss/camera-scan/plan.md`).
  - "Scan with camera" opens the back camera under the search box. A label's Code 128 is read with `barcode-detector` (MIT, zxing-wasm inside; same reader on every browser, its 0.96 MB wasm served by the shop and loaded only when the camera opens). Only the exact SKU is added, with a beep, the item and its price, and the time taken; an unknown SKU or no more stock gives a low tone and nothing is added. The camera stays open; a label held in view is added once, and again only after it has been out of view for 1.5 s.
  - Typing and USB scanners work as before, also with the camera open; a camera scan does not move the focus, so a phone's keyboard stays closed. No beep never stops scanning. The Point of sale cart's "each" is now in Nepali too.
  - Measured (Chrome on Windows, fake camera playing a blurred, noisy video of printed 50 × 25 mm labels): 0.0 to 0.2 s from the frame to the item added; 0.5 to 0.7 s for the first scan after tapping the button (the reader loads once), 0.12 s when opened again. WebKit (Safari's engine): the same reader decodes the printed labels in 5 to 8 ms; WebKit on Windows has no camera, so the camera itself was not run there.
  - Owner: open Point of sale on the live shop on an Android phone (Chrome), an iPhone (Safari) and the Windows PC (Chrome), allow the camera, scan a printed label and write down the time shown. Not tested on real devices here.
  - Checked: 293 backend and 12 frontend tests, lint, `tsc`, build, smoke test; camera scanning at 1280 and 390 width, English and Nepali.
- **Step 25 accuracy test, before building find by photo: passed** (top 5 at least 9 times in 10 was the rule).
  - Photos: "Clothing Dataset for Second-Hand Fashion" (Zenodo 13788681, CC BY 4.0), 60 real garments, 54 of them plain and in look-alike groups (7 black tops, 6 blue jeans, 6 each of black, grey, blue and beige trousers, 6 blue and 6 white tops). The back photo plays the till picture; the front photos are the shop photos, with 140 more garments added as distractors (200 shop photos).
  - Model: DINOv2-small (Meta, Apache-2.0), 8-bit ONNX, 24 MB; centre crop, summary token plus averaged patches.
  - Results with 200 shop photos: right product in the top 5 for 60 of 60 in Python and 59 of 60 in the browser (plain items 54 of 54), first place 49 to 50 of 60. In Chrome on this PC a search took 0.16 s once the model had loaded (1.4 s).
  - Caveat: front and back were photographed in the same booth and light, which is easier than a phone picture at the counter; the owner's own test (below, with step 25) is the real check.
- **Step 25 done, find by photo in Point of sale** (plan: `.boss/photo-search/plan.md`).
  - "Find by photo" under the search box: take a picture (a file on a computer) and see the 5 closest products with photo, price and stock; tap one, then its size and colour. Nothing is added without that tap.
  - The DINOv2 model (24 MB, Apache-2.0) runs in the staff's browser, downloaded once; Render only stores the fingerprints. Each photo gets one when added on the product page or by Import products; "Prepare photos for search" below the Products list does older photos. New table `photoprints` only, tried on a throwaway TiDB first.
  - Measured in Chrome on this PC (throwaway shop, 6 look-alike blue jeans): 0.5 s to the 5 products on desktop, 0.9 s at phone size, model load included once it is in the browser's cache; the right product came first both times. 5 photos prepared in 1.9 s.
  - Owner: open Products on the live shop and press "Prepare photos for search" once. Then at the till, photograph 10 items on the counter, including look-alikes, and note how often the right one is in the 5.
  - Checked: 295 backend and 14 frontend tests, lint, `tsc`, build, smoke test; desktop 1280 and phone 390, English and Nepali. Not tested on a real phone or Safari.

## Feature reference (detailed specs; use only the parts the current slice needs)

Updated 2026-12-12 with the owner's decisions. Work through the tasks in order; each one is sized to be a single focused session. Tick the matching Status box above when a task is done, and add a dated entry under "Log". Follow the working rules at the top (no AI attribution, commit and push after every change, use `/unslop` for UI, re-read this log before editing it).

### Task 1: Scaffold the project (React + Node.js + MongoDB)
**Folder structure (required by the owner).** Two app folders at the repository root, with shared files next to them:

```
KANUNG/
├── kanung-backend/      # Node.js + Express API (TypeScript)
├── kanung-frontend/     # React app (Vite + TypeScript)
├── .gitignore
├── README.md
├── SETUP_GUIDE.md
├── package.json         # root: npm workspaces + scripts that run both apps
└── package-lock.json
```

- `kanung-backend/`: Express API with `src/routes/`, `src/controllers/`, `src/services/` (business logic such as stock), `src/repositories/` (all database access), `src/models/`, `src/middleware/` (auth, roles, validation), `src/config/`, `tests/`, its own `package.json` and `.env.example`.
- `kanung-frontend/`: React with Vite, TypeScript, React Router and Tailwind CSS. Routes: public storefront at `/`, back office at `/admin`, in-store point of sale at `/admin/pos`. Its own `package.json` and `.env.example` (`VITE_API_URL`).
- Root `package.json` uses npm workspaces (`kanung-backend`, `kanung-frontend`) with scripts such as `npm run dev` (starts both, for example with `concurrently`), `npm run build`, `npm run test`, `npm run lint`. One `package-lock.json` at the root.
- `.gitignore` covers `node_modules/`, `dist/`, `build/`, `.env`, logs, and coverage output.
- `README.md`: what the project is, the folder structure, how to run, and the scripts.

**Database for local development: MongoDB with MongoDB Compass.** The owner already has MongoDB Compass installed.
- Local connection string: `mongodb://localhost:27017/kanung` (set as `DATABASE_URL` in `kanung-backend/.env`, and listed in `kanung-backend/.env.example`).
- Note: Compass is only the viewer. The MongoDB Community Server must also be installed and running on the machine (on Windows it usually runs as the "MongoDB" service). The setup guide must cover checking this.
- Stock updates use transactions (Task 3), which need MongoDB to run as a replica set. For local development, configure a single-node replica set (`replication: replSetName: rs0` in `mongod.cfg`, restart the service, run `rs.initiate()` once in the Compass shell) and use `mongodb://localhost:27017/kanung?replicaSet=rs0`.

**`SETUP_GUIDE.md` (fresh laptop setup guide)** must explain, step by step for Windows:
1. Install Node.js (LTS) and Git; clone the repository.
2. Install MongoDB Community Server (if not already installed) and check the service is running.
3. Open MongoDB Compass, connect to `mongodb://localhost:27017`, and create (or let the app create) the `kanung` database.
4. Enable the single-node replica set as described above, and reconnect Compass with `?replicaSet=rs0`.
5. Copy `.env.example` to `.env` in both app folders and fill in the values.
6. `npm install` at the root, run the seed script, then `npm run dev`.
7. How to view the data in Compass (collections such as `products`, `variants`, `orders`, `stockmovements`, `themes`), and how to reset the database by re-running the seed.

**Keep the later move to MySQL easy from day one:**
- All database calls live in `kanung-backend/src/repositories/`; routes and services never call the database driver directly.
- Recommended ORM: Prisma, because it supports both MongoDB and MySQL, so the switch is mostly a schema and migration change. If Mongoose is used instead, keep it strictly inside the repositories.
- Keep the data relational in shape (separate collections that reference each other by id) and avoid MongoDB-only features with no MySQL equivalent.

Other environment variables for `.env.example`: `JWT_SECRET`, `CLIENT_URL`, photo storage keys, bank account details shown at checkout.

Done when `npm run dev` at the root starts both apps, the frontend shows a placeholder storefront and admin page, `GET /api/health` reports the database as connected, the `kanung` database is visible in Compass, and lint passes.

### Task 2: Data model
Collections (tables later in MySQL), at least:
- `Category` (id, name, slug, parentId optional).
- `Product` (id, **productCode unique**, name, slug unique, brand, categoryId, description, gender/target, material, basePrice, status `DRAFT | ACTIVE | ARCHIVED`, timestamps).
- `ProductImage` (id, productId, url, alt, sortOrder).
- `Variant` (id, productId, size, color, **sku unique**, **barcode unique optional**, price override optional, costPrice, stockQuantity, lowStockThreshold).
- `StockMovement` (id, variantId, type `IN | OUT | ADJUSTMENT`, reason `PURCHASE | DELIVERY | SALE | DAMAGE | RETURN | CORRECTION | OPENING`, quantity, note, userId, refOrderId optional, createdAt). Stock changes always go through a movement so there is an audit trail.
- `Order` (id, orderNumber unique, **channel `ONLINE | IN_STORE`**, customer name/phone/email, shipping address (online only), **paymentMethod `COD | BANK_TRANSFER | CASH | CARD | WALLET`**, **paymentStatus `UNPAID | AWAITING_VERIFICATION | VERIFIED | REJECTED | PAID`**, **orderStatus `PENDING | CONFIRMED | SHIPPED | DELIVERED | COMPLETED | CANCELLED | RETURNED`**, subtotal, discount, total, cashierId optional, timestamps).
- `OrderItem` (orderId, variantId, productName snapshot, productCode snapshot, sku snapshot, size, color, quantity, unitPrice snapshot).
- `PaymentProof` (id, orderId, imageUrl, bankReference, amount, uploadedAt, verifiedBy, verifiedAt, rejectionReason).
- `User` (staff: id, name, email unique, passwordHash, role `ADMIN | MANAGER | CASHIER | STAFF`).
- `Theme` and `SiteSettings` (see Task 10).
- Seed script with sample categories, products, variants, one admin user (password read from an env var, never hard-coded), and one default theme.

### Task 3: Stock service (shared business logic)
- `kanung-backend/src/services/stock.ts` with `recordStockIn`, `recordStockOut`, `adjustStock`, each writing a `StockMovement` and updating `Variant.stockQuantity` in one transaction (MongoDB needs a replica set for transactions; see the local replica set setup in Task 1).
- Never let stock go below zero; return a clear error.
- **Stock reservation rule:** an online order reserves its items when it is placed, so two customers cannot buy the last item. Reserved stock is released if the order is cancelled, the bank transfer is rejected, or the order is not paid within a set time (for example 48 hours, configurable in settings).
- Helpers `isLowStock` and `isOutOfStock`.
- Unit tests (Vitest or Jest) for every function, including "not enough stock" and two simultaneous sales of the last item.

### Task 4: Adding products (the workflow staff use)
The owner asked how staff add products in the first place. Build this as a clear, guided flow:
- **Step-by-step "Add product" form** in the admin: (1) basic info (name, category, brand, description, material), (2) photos (drag and drop, reorder, pick the main photo), (3) variants (pick sizes and colors, the system builds the size × color grid), (4) price and cost per variant, (5) opening stock per variant (saved as `StockMovement` with reason `OPENING`), (6) review and publish.
- Products can be saved as `DRAFT` and published later; only `ACTIVE` products show on the storefront.
- **Automatic codes:** the system generates the `productCode` (for example `KAN-000123`) and each variant `sku` (for example `KAN-000123-M-BLK`). Staff can override them, but they must stay unique.
- **Barcode labels:** print a barcode/QR label per variant (from the SKU) to stick on the item, so the cashier can scan it at the counter.
- **Duplicate a product** to quickly add a similar item (same details, new colors or sizes).
- **Bulk import** from a CSV/Excel template for the first big upload of the store's existing stock, with a preview screen that shows errors (missing price, duplicate SKU) before anything is saved.
- Image upload goes to the chosen photo storage (Cloudinary or the hosting's file storage); only the URL is saved in the database.

### Task 5: Telling apart products with the same name
Several products can have the same name (for example two different "Black T-Shirt" items from different suppliers or with different fabric). Handle it like this:
- Every product has a unique `productCode`, and every variant has a unique `sku` (and optional barcode). The code, never the name, is what identifies an item in the cart, orders, stock and reports.
- When staff add a product whose name already exists, show a warning with the existing matches (photo, code, price, brand) and ask "Is this a new product or a new variant of an existing one?".
- Product slugs in URLs are made unique automatically (`black-t-shirt`, `black-t-shirt-2`).
- Everywhere a product is picked (admin search, POS, order lines, stock screens) show photo, name, product code, brand, size, color, and price together, so staff never pick by name alone.
- In the POS and admin, search works by name, product code, SKU, or barcode scan.
- On the storefront, products with the same name are shown with their photo, brand, and price so customers can tell them apart.

### Task 6: Storefront: listing and product detail
- `/` and `/products`: product grid with image, name, price, and an "Out of stock" badge. Filter by category, size, color, price; sort by price and newest; search box.
- `/products/:slug`: photo gallery, description, price, size and color selectors. Disable variants with zero stock and show "Only N left" below the low-stock threshold.
- Read stock live from the API so back-office changes show immediately, as the project goal requires.
- Mobile-first responsive layout; colors, fonts, and homepage sections come from the active theme (Task 10), not hard-coded.
- Run `/unslop` on every storefront page before committing (see working rules).

### Task 7: Online cart and checkout (COD and bank transfer)
- Cart stored client-side (localStorage) keyed by variant SKU, with a cart page to change quantity and remove items.
- Checkout asks for name, phone, email (optional), delivery address, and **payment method: Cash on Delivery or Bank Transfer**. No card gateway for now.
- On submit, the server re-checks stock, reserves it (Task 3), and creates the order.
- **Cash on Delivery:** order is created as `PENDING` / `UNPAID`. Staff confirm it (often by phone), ship it, and when the cash is collected they mark it `PAID` and `COMPLETED`. Stock is taken out (reason `SALE`) when the order is confirmed.
- **Bank Transfer:** after placing the order the customer sees the store's bank details (from settings) and the order number to use as the reference, then uploads a screenshot/receipt of the transfer and enters the transaction reference. The order stays `PENDING` with payment `AWAITING_VERIFICATION`. **The order is not complete until a cashier verifies it** (Task 9). If the customer does not upload proof within the time limit, the order is cancelled and the reserved stock released.
- Order confirmation page and an order-tracking page (by order number + phone) that shows the current status, for example "Waiting for payment verification".
- Notifications (email or SMS) on order placed, payment verified, and shipped are nice-to-haves for this task.

### Task 8: In-store sales (point of sale for walk-in customers)
Customers who come to the shop and buy are recorded as their own transaction type:
- `/admin/pos` screen for cashiers: scan a barcode or search by name/code/SKU, add items, change quantity, apply a discount (with permission), and take payment.
- The POS is used fast on a counter screen: large touch targets, clear totals, keyboard and barcode-scanner friendly. Run `/unslop` on it before committing.
- Orders created here have `channel = IN_STORE`, no delivery address, and payment methods `CASH`, `CARD`, `WALLET` (eSewa/Khalti/QR) or `BANK_TRANSFER`. Customer name and phone are optional.
- The sale completes immediately (`PAID` / `COMPLETED`) and stock goes out at once with reason `SALE`.
- Print or show a receipt (shop name and logo from settings, items with product code, total, payment method, cashier name).
- Returns and exchanges at the counter put items back in stock (reason `RETURN`) and are linked to the original receipt.
- Reports (Task 11) can show online and in-store sales separately and together. A daily "cash drawer" summary per cashier is a nice-to-have.

### Task 9: Admin: staff login, roles, and payment verification
- `/admin/login` with email + password; passwords hashed with bcrypt or argon2; JWT in an httpOnly cookie.
- Middleware that protects every admin page and admin API route. Roles: `ADMIN` (everything, including settings and themes), `MANAGER` (products, stock, orders, reports), `CASHIER` (POS and payment verification), `STAFF` (stock in/out only). Rate-limit the login route.
- **Payment verification queue** for cashiers: a list of bank-transfer orders `AWAITING_VERIFICATION`, showing the uploaded proof, reference, amount, and order total. The cashier checks the bank account, then clicks **Approve** (payment `VERIFIED`, order `CONFIRMED`, stock goes out) or **Reject** with a reason (customer is told, stock released). Record who verified and when.

### Task 10: Admin-editable layout, theme, and custom themes (no code changes)
The admin must be able to change how the store looks without touching the program:
- **Theme settings stored in the database**, edited at `/admin/appearance`: primary/secondary/accent colors, background color, text and heading colors, button colors, fonts, logo, favicon, banner images, and announcement bar text.
- Run `/unslop` on the default theme and on the appearance editor itself. The default theme should be good enough that the shop looks finished before the admin changes anything.
- The React app loads the active theme from the API and applies it with CSS variables, so a change shows on the site right away without a rebuild or redeploy.
- **Layout editor for the homepage and key pages:** the page is a list of sections (hero banner, featured products, category grid, new arrivals, promo banner, text block, testimonials) that the admin can add, remove, reorder, and edit (text, images, which products/categories to show). Store the layout as data, not code.
- **Editable text content:** store name, contact details, footer text, about page, shipping and return policy, bank details shown at checkout.
- **Custom themes for days, occasions, and seasons:** the admin can create and save many themes (for example "Dashain", "Tihar", "Christmas", "Summer Sale", "Winter"), each with its own colors, banners, and layout. Each theme can be activated manually or **scheduled with a start and end date**, and the site switches automatically and returns to the default theme afterwards.
- **Live preview** before publishing, and a "reset to default" button so a bad change can be undone. Keep a version history of theme changes.
- Check color contrast in the editor and warn if text would be hard to read.

### Task 11: Admin: orders and reports
- Orders list with filters by channel (online / in-store), status, payment method, and date; order detail page with status updates and history. Cancelling or returning a paid order offers to put the items back in stock.
- Reports: sales per day/week/month, split by online vs in-store and by payment method; top-selling products (by product code, so same-name items are not merged); current stock value at cost; low-stock and out-of-stock report; pending bank-transfer verifications. CSV/Excel export.
- Low-stock and out-of-stock list on the admin dashboard.

### Task 12: Quality, testing, and deployment
- Input validation with Zod on every form and API route; file upload limits and type checks for payment proofs and product photos.
- End-to-end tests (Playwright) for: browse → cart → COD checkout; bank-transfer checkout → upload proof → cashier approves → order confirmed; POS sale reduces stock; admin changes theme → storefront shows new colors; same-name products stay separate in cart and stock.
- GitHub Actions workflow that runs lint, type check, unit tests, and e2e tests on every push and pull request.
- Deploy: for now Node.js API + MongoDB Atlas on a host that supports Node (or the customer's web hosting if it supports Node.js); React build served as static files.
- Basic SEO (page titles, meta descriptions, Open Graph images) and an accessibility pass.

### Task 13: Later: move from MongoDB to MySQL on the web hosting
- Confirm the customer's web hosting supports Node.js apps (many shared hosts only run PHP; if not, keep the Node API on a separate Node host and use the hosting's MySQL remotely, or pick a VPS).
- Switch the Prisma datasource (or write the MySQL repositories), create the MySQL schema and migrations, and write a one-off script to copy all data (products, variants, stock movements, orders, users, themes) from MongoDB to MySQL, then compare counts and stock totals.
- Run the full test suite against MySQL before switching production.

### Task 14: Handover
- Short admin user guide: adding products and bulk import, printing labels, recording stock, POS sales, verifying bank transfers, changing the theme and scheduling occasion themes.
- Backup plan for the database and a list of accounts the customer will own (domain, hosting, database, photo storage).
- Customer review session; record feedback as new tasks in this log.

### Housekeeping for this log
- Keep the Status checklist in step with these tasks.
- Add a dated entry under "Log" at the end of every working session.

