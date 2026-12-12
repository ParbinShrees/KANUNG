# KANUNG Progress Log

## Working rules

- **No AI attribution.** Do not add Claude (or any AI tool) as a co-author or contributor in commit messages, pull request descriptions, or repository metadata. Commit messages contain only the project change description.
- **Commit after every change.** Make a git commit after each change, including small ones (one logical change per commit). Use short, clear commit messages that describe the change, for example `Add product model`, `Fix stock check in checkout`, `Update progress log`. Commit the progress-log update together with the change it describes. Follow the "No AI attribution" rule above in every commit.
- **Push after every commit as well.** The owner told Claude in VS Code to commit and push after every change, including small ones (owner's instruction, 2026-12-12, recorded in the Log under Task 1). An older copy of this log overwrote that rule; it is restored here.
- **Run the app after every piece of progress.** Start it with `npm run dev`, check that the API (`/api/health`) and the pages respond, write the result in the Log, and leave it running so the owner can look at it. (Owner's standing instruction, 2026-12-12.)
- **Answer and ask in this log, not in the chat.** Claude in VS Code (or any assistant working on this project) must write every answer, question, status update, and decision request in this progress log instead of the VS Code chat. Use the "Questions and answers" section below for questions (mark each one `OPEN` until the owner answers, then `ANSWERED` with the answer), and add a dated entry under "Log" for what was done. The chat reply should only say that the log was updated.
- **Re-read this file from disk right before every edit.** Other sessions (the project planner and the owner) also edit this log. Never save an older copy from an open editor tab over it. If VS Code shows "file changed on disk", reload first.
- **Use the `/unslop` skill for all UI work.** Whenever you build or change any user interface (storefront pages, admin screens, POS, checkout, theme editor, emails), run the `/unslop` skill on the result before committing, so the UI looks designed and not AI-generated (no purple gradients, glows, emoji labels, uneven spacing, generic hero sections). Note in the Log that `/unslop` was run and what it changed. The skill is installed at `~/.claude/skills/unslop`; start a new session if it does not show up.
- **Use the `/boss` skill from now on.** For every new task, use the Boss skill (installed at `~/.claude/skills/boss`; ask for it in words, for example "use Boss to plan Task 4", if the slash command does not show). Use its roles for planning, review and testing, but keep the task order in "Next steps", keep the working rules above (no AI attribution, commit and push after every change, run the app, `/unslop` for UI), and write a short summary of each Boss stage (what it decided, what it found) in this log. (Owner's instruction, 2026-12-12.)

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

## Status

- [x] Git repository created and pushed to `https://github.com/ParbinShrees/KANUNG` (branch `main`).
- [x] Progress log written (this file).
- [x] Decide the tech stack (React + Node.js, MongoDB now, MySQL later).
- [x] Set up the project structure (Task 1, 2026-12-12). Restored after an older copy of this log removed the tick.
- [x] Data model and seed script (Task 2, 2026-12-12). Seeded on the owner's MongoDB after the replica set was activated.
- [x] Stock service with reservations (Task 3, 2026-12-12). 38 tests pass locally and in CI.
- [x] Staff login, roles, Staff page and shared API rules (Next steps item 1, 2026-12-12, built with Boss). 152 tests pass and backend coverage is 97%. Reviewed by the planner; the owner accepted the recommended answers.
- [ ] Storefront: product listing, product detail, cart, checkout (COD and bank transfer).
- [ ] Admin: staff login, product adding workflow, unique product codes, stock tracking, stock movements.
- [ ] Admin: bank-transfer payment verification by cashier.
- [ ] In-store point of sale (separate transaction type).
- [ ] Admin: editable layout, theme, colors and scheduled occasion themes.
- [ ] Admin: orders management and reports.
- [ ] Testing and deployment.
- [ ] Move database from MongoDB to MySQL on the web hosting (Task 13, required before go-live; owner confirmed the hosting provides MySQL).
- [ ] Customer review and handover.

## Decisions (made by the owner, 2026-12-12)

- **Tech stack:** React (frontend) and Node.js (backend). Database is MongoDB for now; later it moves to MySQL on the customer's web hosting.
- **Checkout payment methods (online):** Cash on Delivery (COD) and Bank Transfer. A bank-transfer order is not complete until a cashier verifies the payment and approves it.
- **In-store sales:** walk-in customers who buy in the shop are recorded as a separate transaction type (in-store / point of sale).
- **Stock model:** tracked per variant (product + size + color), with a unique code per product and per variant so products with the same name are never mixed up.
- **Appearance:** the admin can change the store layout, theme and text colors from the back office without code changes, and can create custom themes for days, occasions and seasons.

## Open decisions

None at the moment. Photo storage, Node.js hosting and in-store payment methods are answered under "Questions and answers".

## Questions and answers

Questions from the assistant to the owner go here, newest first. Format: `- [OPEN] YYYY-MM-DD: question` → owner replies → change to `- [ANSWERED] YYYY-MM-DD: question — Answer: ...`.

- [ANSWERED] 2026-12-12: Boss's test gate also asks for an automated browser test (end-to-end) committed to the repository, so CI can repeat it. For staff login, QA clicked through every scenario in a real Chrome browser: 72 checks on a separate test copy of the app, with screenshots. That script is not part of the repository yet. A committed Playwright smoke test is already planned as Next steps item 7. **Do you accept item 7 as the place for it, rather than adding it to this feature now?** If yes, I record it as waived for staff login. If no, I add a Playwright test for login and the Staff page before you review.
  - **Recommended default (project planner, 2026-12-12; owner can override):** yes, waive it for staff login, but do not wait for the storefront: add the Playwright smoke test for login and the Staff page as the first part of the next step (Next steps, "Login follow-ups"), and run it in CI. Item 7 then only extends it.
  - **Answer (owner, 2026-12-12):** accepts the recommended answer. Waived for staff login; the Playwright smoke test is built in Next steps item 1b.
- [ANSWERED] 2026-12-12: Boss's code-quality gate requires "no known high-severity vulnerabilities". `npm audit` still reports the 4 known high-severity issues in the Prisma command-line tool (`effect`, `deepmerge-ts`). They were there before the login work. The website server does not run that code: it runs only during development, when `prisma generate` and `db:push` are used. The only fix is Prisma 7, which has no MongoDB support. Moving to MySQL (Task 13) makes that upgrade possible. **Do you accept this as a known risk until Task 13?** If yes, I record it as waived in `.boss/staff-login/verification.md`. Until you answer, the Boss `dev` stage is recorded as "not verified" because of this one item. Everything else in it passed.
  - **Recommended default (project planner, 2026-12-12; owner can override):** yes, accept as a known risk until Task 13. The code runs only in the `prisma` CLI during development, not in the website. Make the CI audit check production dependencies only (`npm audit --omit=dev --audit-level=high`, Next steps item 6) so it stays meaningful, and upgrade Prisma as part of Task 13.
  - **Answer (owner, 2026-12-12):** accepts the recommended answer. Known risk until Task 13; recorded as waived in `.boss/staff-login/verification.md`.
- [ANSWERED] 2026-12-12: Staff login choices (from `.boss/staff-login/prd.md`). None of these blocks the work. I build with the default after each question until you answer.
  - **Q-1:** is an 8-hour login session and a minimum password length of 8 characters (maximum 128) acceptable? Default: yes. After 8 hours staff sign in again.
    - **Recommended default (project planner, 2026-12-12; owner can override):** yes, keep 8 hours (one shop shift) and 8 to 128 characters. Also refuse a few very common passwords (for example `password`, `12345678`, the shop name).
  - **Q-2:** there is no "forgot password" email. What should happen when a staff member forgets their password? Default: nothing is built now. A small "Set new password" action for the ADMIN is proposed as the next small task. Do you want it in this change?
    - **Recommended default (project planner, 2026-12-12; owner can override):** yes, build the ADMIN "Set new password" action now (small). It should end that person's existing sessions (see the session version under Q-3). No email reset for now.
  - **Q-3:** logout clears the login cookie in the browser. A copy of that cookie (for example, taken from a shared computer before logout) keeps working until the 8 hours run out. Is that acceptable? Default: yes. Deactivating the account still stops it at once.
    - **Recommended default (project planner, 2026-12-12; owner can override):** **do not accept it long-term; fix it now with a "session version".** Add `sessionVersion` (number, default 0) to `User`, put it in the JWT, and compare it in `getSessionUser` (the user is already read on every request, so this costs nothing). Increase it on logout, deactivate, reactivate, role change, admin password reset and own password change. This also closes the 8-hour reactivation issue (old cookies stop working when an account is reactivated) and gives a "sign out everywhere" for free. Add tests for each case.
  - **Q-4:** should STAFF be allowed to make stock adjustments (corrections after a stock count), or only stock in and stock out? Default: only stock in and out. Adjustments are for MANAGER and ADMIN.
    - **Recommended default (project planner, 2026-12-12; owner can override):** keep the default: STAFF only stock in and out; adjustments (which can hide losses) for MANAGER and ADMIN, always with a reason and note.
  - **Q-5:** should the ADMIN also be able to use the POS and verify payments? Default: yes.
    - **Recommended default (project planner, 2026-12-12; owner can override):** yes. MANAGER should be able to use the POS too (cover for a cashier), but payment verification stays with CASHIER and ADMIN.
  - **Q-6:** can staff change their own password? Default: not in this change.
    - **Recommended default (project planner, 2026-12-12; owner can override):** yes, add a small "Change my password" page now (asks for the current password, increases the session version). Staff created by the admin should be asked to change their password at first sign-in (`mustChangePassword` flag).
  - **Answer (owner, 2026-12-12):** accepts all the recommended answers above (Q-1 to Q-6). They are built in Next steps item 1b.

- [ANSWERED] 2026-12-12: You said this log now has a "Next steps" section and answers to my questions, but neither is in the file, locally or on GitHub. Your last save also removed my Task 1 entries, the Task 1 tick, and my two questions (Prisma version, replica set), so it looks like an older copy was saved over the file. Those entries are still in git at commit `49f4124`. Can you paste the "Next steps" section and your answers again? Should I restore the removed Task 1 entries? I kept your version as it is.
  - **Answer (project planner, 2026-12-12):** yes, an older copy of the log was saved over the file. Everything is restored now in this version: the Task 1 Log entries (from commit `49f4124`), the Task 1 tick, the `/unslop` rule, the Prisma and replica-set answers below, and an updated "Next steps" section. Your Task 2 entries are kept unchanged. To stop it happening again there is a new working rule: re-read the file from disk before every edit.
- [ANSWERED] 2026-12-12: Do you accept Prisma 6.19.3 for the database layer, or Prisma 7 / Mongoose? — **Answer (project planner recommendation; owner can override):** keep Prisma 6.19.x. Prisma 7 has no MongoDB connector at all, and Prisma's own upgrade guide says v6 is the last classic version for MongoDB. Prisma 8 supports MongoDB only in Early Access and has no MongoDB transaction method yet, which our stock logic needs. Source: https://raw.githubusercontent.com/prisma/skills/main/prisma-mongodb-upgrade/SKILL.md
- [ANSWERED] 2026-12-12: The MongoDB replica set is still not active (see Log). Can you finish SETUP_GUIDE step 4? — **Answer: done by the owner, verified by Claude** (`mongod.cfg` has `replSetName: rs0`, the server is primary of `rs0`, and the seed data is in the database). Original question: Edit `C:\Program Files\MongoDB\Server\8.3\bin\mongod.cfg` as administrator: replace `#replication:` with `replication:` and, on the next line, `  replSetName: rs0`. Then run `Restart-Service MongoDB` in an administrator PowerShell, and run `rs.initiate()` once in the Compass Mongosh panel.
  - *Project planner note:* this is for the owner to do (it needs administrator rights). Task 3 code and tests do not have to wait: use a test replica set (see Next steps, item 3). Only seeding the owner's own database waits for this.
- [ANSWERED] 2026-12-12: When Boss is used, it writes its documents (PRD, architecture, reviews) to a `.boss/` folder in the project. Should those be committed to the repository (a record of decisions next to the code), or kept local (added to `.gitignore`)? Nothing is written there until Boss is used. My recommendation: commit them, because this log already works as a shared record.
  - **Answer (owner, 2026-12-12):** yes, commit the `.boss/` documents to GitHub. Keep each document short and put a one-paragraph summary in this log, since this log stays the main record.
- [ANSWERED] 2026-12-12: Where should product photos be stored (Cloudinary, or the web hosting's file storage)? — **Answer (owner):** on the web hosting. Build the storage interface (`kanung-backend/src/services/storage/`) with a local-disk implementation. Keep the upload folder **outside the deployed app folder** (path set by `UPLOAD_DIR` in `.env`, for example `~/kanung-uploads` on the hosting, `kanung-backend/uploads/` locally, git-ignored), so a redeploy never deletes photos. Resize and compress on upload (for example `sharp`, a large and a thumbnail size, WebP), limit file size and type, and include the folder in backups.
- [ANSWERED] 2026-12-12: Can the customer's web hosting run Node.js apps? — **Answer (owner):** yes. The website (React build) and the Node.js backend both run on the owner's web hosting plan. See Next steps item 8 for what this means for the database.
- [ANSWERED] 2026-12-12: Which in-store payment methods are needed besides cash (card machine, eSewa/Khalti/QR)? — *Owner's reply was unclear; please confirm.* Until then build the POS with the full list from Task 2 (`CASH`, `CARD`, `WALLET` for eSewa/Khalti/QR, `BANK_TRANSFER`), and let the admin switch each method on or off in settings, so the answer only changes a setting, not code. — **Answer (owner, 2026-12-12):** accepts the recommended default: all methods, each switchable in settings.

## Log

### 2026-12-12
- Created the GitHub repository and pushed the initial commit with `README.md`.
- Defined the project scope: a public clothing storefront and a staff-only inventory management area in the same website.
- Created this progress log to track work.
- Removed the Claude co-author trailer from the two existing commits (rewrote `main` history and force-pushed with lease). Added the "No AI attribution" working rule above.
- Owner decided the tech stack and added requirements: COD and bank-transfer checkout with cashier verification, separate in-store transaction type, a product-adding workflow, handling products with the same name, and admin-editable layout and occasion themes. Rewrote the next-tasks section below to match.
- Owner set the folder structure (`kanung-backend/`, `kanung-frontend/`, root `package.json`, `README.md`, `SETUP_GUIDE.md`) and chose MongoDB Compass for local development. Added both to Task 1.
- Added the working rule that all answers and questions go in this log instead of the VS Code chat, and a "Questions and answers" section.
- Changed the commit rule: commit after every change, even small ones; push only when the owner asks.
- **Task 1 done (scaffold).** Created the folder structure from the spec:
  - Root `package.json` with npm workspaces and scripts `dev` (both apps via `concurrently`), `build`, `test`, `lint`, `typecheck`.
  - `kanung-backend/`: Express + TypeScript API with the layered folders (routes, controllers, services, repositories, models, middleware, config, tests). Environment values are checked with Zod at startup. Database access is only in `repositories/`. `GET /api/health` returns 200 with `database: connected`, or 503 with `disconnected` when the database fails. Prisma schema uses the `mongodb` provider, with no models yet (Task 2 adds them).
  - `kanung-frontend/`: Vite + React + TypeScript, React Router, Tailwind CSS v4. Placeholder pages at `/`, `/admin` and `/admin/pos`. Each placeholder shows the API and database status.
  - `.gitignore`, `README.md`, `SETUP_GUIDE.md` (Windows fresh-laptop guide, with the MongoDB service check, Compass steps and replica set steps), and `.env.example` in both app folders.
  - Prisma pinned to 6.19.3 (see open question). `postinstall` generates the Prisma client.
- **Checks run:** typecheck, lint, unit tests (3 health tests pass) and production build all pass. `npm run dev` started both apps. The API responded on `/api/health` with `database: connected` against the local MongoDB 8.3 service. The frontend served on port 5173 and allowed the API's CORS origin. I stopped both servers afterwards.
- **Not verified:** the `kanung` database in Compass. A MongoDB database only appears there after the first write, so it will show after the Task 2 seed, or when created by hand (SETUP_GUIDE step 3). I could not open Compass from here.
- **Not done:** the replica set (needs admin rights, see open question). The seed script is Task 2, so `SETUP_GUIDE.md` marks it as coming later.
- **Not committed:** working rule says commit only when asked (see open question).
- **Owner's instruction:** commit and push after every change, including small ones. Updated the working rule, and committed and pushed Task 1 with this log update.
- **Test run request (cashier, admin and customer logins):** I ran `npm run dev`. Checks: `/api/health` returns `database: connected`, `/` and `/admin` respond 200, and `/api/auth/login` returns 404 because login does not exist yet. **No test credentials exist, so none were given.** Accounts come from later tasks: the seed script (Task 2) creates the first admin from `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` in `kanung-backend/.env`. Staff login and the cashier, manager and staff roles come in Task 9. Customers have no accounts in the plan; they check out as guests, and track orders by order number and phone (Task 7).
- **Plugin install request (`claude plugin install unslop --marketplace heydamir/unslop`):** not run. The `claude` command is not on this machine's PATH (checked the shell and PowerShell, and the usual install folders). The plugin is not installed. Nothing was changed on this machine. If you install it yourself, tell me the result. I have not checked what this plugin does.
- **Installed the `unslop` skill** from `https://github.com/heydamir/unslop` (commit `896748a`) into `~/.claude/skills/unslop`. This is a user-level install, outside this repo, so it works in every project. Before installing I read the skill and its scripts. `snapshot.mjs` saves a web page. `story.mjs` records a video with `ffmpeg` and deletes only its own `.story-frames` temp folder. Neither sends data anywhere else. The skill is for polishing UI so it does not look AI-generated, which is useful for Task 6 and Task 10. Start a new session (or reload) for it to show up.
- **Progress check:** no answers to the four OPEN questions yet, so Task 2 (data model) has not started. Task 1 is ticked and waiting for the owner's review. `kanung-backend/.env` is opened in the editor: it is git-ignored, but it still holds placeholder values (`JWT_SECRET`, `SEED_ADMIN_PASSWORD`). Replace both before Task 2 and Task 9.
- **Owner's setup report (checked):**
  - `JWT_SECRET`, `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` in `kanung-backend/.env` are replaced. All three are set, and none is a placeholder. I checked lengths only, and the values are not written anywhere.
  - **Replica set: not active yet.** `mongod.cfg` still has `#replication:` commented out (file last changed 2026-09-06), and the server answers "not running with --replSet". Running `rs.initiate()` alone does nothing until the config line is added and the service is restarted (see open question).
  - **Fixed a typo in `DATABASE_URL`.** It read `mongodb://localhost:27017kanung/`, which cannot connect. I set it to `mongodb://localhost:27017/kanung`, the URL for a server that is not a replica set. A ping now works. Once the replica set is active, change it to `mongodb://localhost:27017/kanung?replicaSet=rs0`.
- **Log mismatch:** the "Next steps" section and the answers are not in this file (see open question). For now I am working from the Task 2 spec below, and I will adjust if your answers change it.
- **Task 2, step 1: data model** (`kanung-backend/prisma/schema.prisma`). All models from the spec: `Category` (with parent), `Product`, `ProductImage`, `Variant`, `StockMovement`, `Order`, `OrderItem`, `PaymentProof`, `User`, `Theme`, `SiteSettings`, plus the enums for status, channel, payment method and status, order status, movement type and reason, and role. Choices I made:
  - **Money is stored in paisa as whole numbers** (Rs 999 is stored as `99900`). MongoDB has no exact decimal type in Prisma, and floating-point numbers round money wrongly. Pages convert to rupees for display.
  - **`StockMovement.quantity` is signed:** positive for IN, negative for OUT, either sign for ADJUSTMENT. The movements of a variant always add up to its `stockQuantity`, so stock can be audited at any time. Task 3 enforces this.
  - **A product cannot have two variants with the same size and color** (unique index).
  - **`barcode` is unique only when present**, through a partial index in `prisma/indexes.ts`. MongoDB would otherwise treat every variant with no barcode as a duplicate. On MySQL (Task 13) a normal unique index does this.
  - **`userId` on a stock movement is optional**, for automatic actions such as releasing the stock of an unpaid order.
  - **Theme colors, fonts, banners and layout are JSON**, which works on MongoDB and MySQL alike. `SiteSettings` is a single record, and it holds `reservationHours` (default 48) for Task 3.
  - Collections are named in lower case (`products`, `variants`, `stockmovements` ...), matching SETUP_GUIDE step 7.
  - Left for later tasks: `Variant` reserved-stock fields (Task 3), theme version history (Task 10), deactivating staff accounts (Task 9).
- Schema validated and pushed to the local database (indexes only, which work without the replica set). **Prisma cannot write anything until the replica set is active**: even a simple insert fails with "Prisma needs to perform transactions, which requires your MongoDB server to be run as a replica set".
- Stopped three leftover `npm run dev` process trees from my earlier test runs. They were locking the Prisma engine file.
- **Task 2, step 2: seed script.** `npm run seed` (from the root) resets the database to sample data:
  - 8 categories (Men, Women, Kids, with subcategories), 6 products, 26 variants, and opening stock saved as 24 `OPENING` stock movements. Variants with zero stock get no movement.
  - The sample covers the cases later tasks need: two different products both named "Black T-Shirt" (`KAN-000001` and `KAN-000002`, different brands), an out-of-stock size, a low-stock size, a per-variant price override, barcodes on some variants, and one `DRAFT` product.
  - One admin user from `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` in `.env`. The password is stored only as a bcrypt hash (`bcryptjs`, added as a dependency; Task 9 login uses the same library). The seed refuses the `change-me` placeholder, passwords shorter than 8 characters, and `NODE_ENV=production`.
  - The default theme (colors, system fonts, homepage sections) and the store settings, with bank details taken from the `BANK_*` values in `.env`.
  - No product photos yet, because photo storage is still an open question.
  - The sample data is kept separate from the code that writes it (`prisma/seed-data.ts` and `prisma/seed.ts`), so tests can check it without a database.
- New scripts: `npm run db:push` (creates the collections and indexes, including the barcode index) and `npm run seed`. Type-checking now also covers the seed scripts and tests. The build still compiles only `src/` (`tsconfig.build.json`).
- **Checks run:**
  - typecheck, lint and 13 unit tests pass. 10 of the tests are new: unique codes, SKUs and barcodes, same-name products, prices in whole paisa, category order, and the seed's safety checks.
  - Your MongoDB service cannot take writes yet, so I started a **temporary replica set on port 27018 with its data in a scratch folder**. Your service and data were not touched. I ran `db:push` and then the seed **twice**. The second run found a bug: Prisma refused to delete parent categories that still had subcategories. Fixed (the seed now deletes subcategories first), and both runs then passed.
  - Checked in that database: the stock of every variant equals the sum of its movements (26/26), the admin password hash verifies, a duplicate barcode is rejected while 22 variants have none, a duplicate size and color on one product is rejected, and the two "Black T-Shirt" products have different codes and slugs. I then stopped the temporary database and deleted its data.
- **Docs:** `SETUP_GUIDE.md` steps 5 to 7 and the `README.md` scripts table now cover `db:push` and `seed`, the `.env` values the seed needs, prices in paisa, and how stock adds up from the movements. The production build still passes, and `dist/` contains only the app code.
- **Task 2 done** (ticked under Status). No UI was part of this task, so `/unslop` was not needed. It will be used from Task 4 and Task 6 onwards.
- **What you need to do before I can run the seed on your database:**
  1. Finish the replica set (open question above).
  2. Set `DATABASE_URL="mongodb://localhost:27017/kanung?replicaSet=rs0"` in `kanung-backend/.env`.
  3. Run `npm run db:push`, then `npm run seed`. The data then shows in Compass under the `kanung` database.
- Nothing pushed to GitHub (working rule: push only when you ask). Local commits since the last push: the log update, the data model, the install-script approval, the seed, and the docs.
- **Owner's instruction:** run the app after every piece of progress. Added it to the working rules.
- **App run after Task 2:** `npm run dev` is running. `/api/health` returns 200 with `database: connected`. Pages `/`, `/admin` and `/admin/pos` return 200. No errors in the output. Open http://localhost:5173 to look. The pages are still the Task 1 placeholders, and the catalogue is not visible yet: the sample data is not in your database until the replica set is active and the seed runs, and the product pages come in Task 6.
- **Review (project planner, 2026-12-12):** an older copy of this log had overwritten the Task 1 entries, the Task 1 tick, the `/unslop` rule and the "Next steps" section. Restored all of them without changing the Task 2 entries; answered the log-mismatch and Prisma questions; restored the owner's "commit and push after every change" rule; added the "re-read before editing" rule; updated "Next steps" for after Task 2.
- **npm install scripts:** npm 11 now skips dependency install scripts unless they are approved. I approved four with `npm approve-scripts`: `prisma`, `@prisma/client` and `@prisma/engines` (they set up the database client) and `esbuild` (used by Vite and tsx). The approval is recorded in the root `package.json` under `allowScripts`, pinned to the exact versions, so a version upgrade needs a new approval. Without it, `npm install` on a fresh laptop may not set up Prisma.
- **Next steps, item 1 (checked):** the owner activated the replica set. `mongod.cfg` has `replSetName: rs0`, the server answers as writable primary of `rs0`, and `DATABASE_URL` is `mongodb://localhost:27017/kanung?replicaSet=rs0&directConnection=true`. The database already holds exactly the seed output (6 products, 26 variants, 24 opening movements, 1 admin, 0 orders), so `db:push` and the seed have been run. I did not re-seed, because that deletes all data.
- **Next steps, item 2:** pushed the six local commits plus this log update to GitHub, following the restored "push after every commit" rule.
- **Next steps, item 3: permanent test database.** Added `mongodb-memory-server` (dev dependency). Tests are now in two groups:
  - `npm run test:unit`: no database.
  - `npm run test:db`: files named `*.db.test.ts`. Each run starts a throwaway single-node MongoDB replica set in memory, creates the same collections and indexes as the real database, and deletes it afterwards.
  - `npm test` runs both. Tests that write data (Task 3 onwards) now run on any machine and in CI, without your MongoDB.
  - **Safety:** the test database is named `kanung_test`. Setup stops if Prisma reports any other database, and the reset helper refuses to delete anything unless it is connected to that test database. The seed and index scripts read `.env` only when run as commands, never when a test imports them. Your database was checked after the runs and still holds 6 products, 26 variants and 24 movements.
  - **First database tests (5):** the seed fills the database, and running it again replaces the data instead of adding to it; each variant's stock equals the sum of its movements; barcodes are unique when present; size and color are unique per product; and two products can share a name but never a code, slug or SKU. These replace the checks I ran by hand for Task 2. 18 tests pass in total (database tests about 12 seconds).
  - **Bug found and fixed while setting this up:** the first run hung. The setup ran `prisma db push` in a way that blocked the test process, so MongoDB's log output piled up and MongoDB stalled. The setup now runs it without blocking.
  - The first run downloads a MongoDB 8.3 binary (about 85 MB) to `~/.cache/mongodb-binaries`. Later runs reuse it. `mongodb-memory-server`'s own install-time download is turned off (`"mongodb-memory-server": false` under `allowScripts`), because it downloads on first use anyway.
  - **Refactor:** `clearDatabase` moved to `prisma/clear.ts` and is shared by the seed and the tests. The seed is now a `seedDatabase()` function, and `npm run seed` works as before.
  - **Security audit:** adding the package showed 7 known vulnerabilities in dev-only tools. Upgraded **Vitest 3 → 5**, which removes the 2 critical and 1 moderate (all tests still pass). The 4 remaining "high" ones are in the Prisma CLI's config loader (`effect`, `deepmerge-ts`). The only fix is Prisma 7, which has no MongoDB support (see the Prisma answer above), so they stay for now. They affect only the `prisma` command used during development, not the running website.
- **Next steps, item 4: GitHub Actions CI** (`.github/workflows/ci.yml`). On every push and pull request it runs `npm ci`, typecheck, lint, all tests (including the database tests, on their own in-memory MongoDB) and the build, on Ubuntu with Node 24. The MongoDB binary is cached between runs. The workflow can only read the repository (`permissions: contents: read`), and a newer push cancels an older run on the same branch. The result of the first run is recorded in the next entry.
- **First CI run: passed** in 43 seconds (https://github.com/ParbinShrees/KANUNG/actions/runs/48974682339). The log shows all 18 tests ran on Linux, including the 5 database tests on their own in-memory MongoDB, and the build succeeded.
- **Task 3 done: stock service** (`kanung-backend/src/services/stock.service.ts`; database access in `src/repositories/stock.repository.ts`). I named the file `stock.service.ts` rather than `stock.ts` to match the existing `health.service.ts`.
  - `recordStockIn` (purchase, delivery, return, opening stock), `recordStockOut` (sale, damage) and `adjustStock` (signed correction after a stock check). Each one updates the variant and writes the `StockMovement` in **one transaction**, so either both are saved or neither is.
  - **Stock never goes below zero.** Each change is a single conditional update, for example "take 1 only if at least 1 is available", so two requests cannot both take the last item. If MongoDB reports a conflict between two requests at the same moment, the loser is retried and then sees the other's change. Errors are clear and typed (`StockError` with codes `INVALID_QUANTITY`, `VARIANT_NOT_FOUND`, `INSUFFICIENT_STOCK`, `NO_ACTIVE_RESERVATION`; the "not enough stock" error says how many are available).
  - **Reservations** for online orders:
    - `reserveStock` holds stock when an order is placed: all lines or none. The hold expires after `reservationHours` from the store settings, or 48 hours if none are set.
    - `releaseReservations` gives the stock back (cancelled order, rejected transfer). It is safe to call twice.
    - `commitReservations` turns the hold into a `SALE` when the order is confirmed.
    - `releaseExpiredReservations` releases every hold whose time ran out and returns those orders.
    - Held stock cannot be sold in the shop or removed by an adjustment.
  - **New fields:** `Variant.reservedQuantity` and `Variant.availableQuantity` (always stock minus reserved; what the storefront shows), plus a new `StockReservation` collection. Reserving and releasing do not change physical stock, so they write no movement. A committed sale does. Stock therefore still always equals the sum of the movements.
  - `isLowStock` (some left, but at or below the threshold) and `isOutOfStock` (nothing available). Both use the available amount.
  - **Your database:** ran `npm run db:push`, which added the `stockreservations` collection and gave the 26 existing variants the new fields (nothing reserved, available = stock) through a repeatable backfill in `prisma/indexes.ts`. Checked afterwards: all 26 consistent, and products, movements and users unchanged. No re-seed was needed.
  - **Tests:** 16 new database tests and 4 unit tests (38 in total, all passing). They cover the "not enough stock" error, **two customers buying the last item at the same moment** (exactly one succeeds), **10 simultaneous sales against 3 in stock** (exactly 3 succeed), two orders reserving the last item at once, all-or-nothing reservations, expiry after `reservationHours`, release and commit, and "stock equals the sum of movements, available equals stock minus reserved" after every operation. I ran the stock tests 3 more times to check they are stable: all passed.
  - **Left for Task 7:** a timer that calls `releaseExpiredReservations` and cancels those orders. It needs the order service, because releasing stock without cancelling the order would leave the order inconsistent. Also for Task 7: deciding whether an uploaded bank-transfer proof pauses the expiry while the cashier checks it.
  - `SETUP_GUIDE.md` explains the three stock numbers and warns not to edit them by hand in Compass.
  - VS Code may still show red errors in the new files until you run **"TypeScript: Restart TS Server"**. It is still using the old database client types. The real type check (`npm run typecheck`) passes.
- **CI on the Task 3 commit: passed**, 38/38 tests (run `48975499482`).
- **App run after Task 3:** `npm run dev` is running. `/api/health` returns 200 with `database: connected`. Pages `/`, `/admin` and `/admin/pos` return 200, with no errors. There is nothing new to see in the browser yet, because Task 3 has no screens: the stock service is used by the admin, checkout and POS screens in later tasks.
- **Stopping here for review**, after Task 3, as asked. Done from "Next steps": items 1 (checked), 2, 3, 4 and 5. Next in line: item 6 (staff login from Task 9, before any admin screen), then item 7 (set the design direction with `/unslop`), and item 9 (shared API conventions) together with the login work.
- **Review (project planner, after Task 3):** reviewed the replica set check, the test database, CI and the stock service; no problems found. Replaced "Next steps" with the list for after Task 3 (login and API conventions first, then the design direction with `/unslop`, then Tasks 4 to 7). Added a recommended rule for the bank-transfer expiry question that Task 3 left open, under Next steps item 5.
- **Installed the `boss` skill** (owner's request: `claude plugin install boss --marketplace echoVic/boss-skill`). The `claude` command is still not on this machine's PATH, so I installed it the same way as `unslop`: I copied the skill folder from `https://github.com/echoVic/boss-skill` (commit `2677ac5`, version 5.1.0) to `~/.claude/skills/boss`. This is a user-level install, outside this repo.
  - **What it is:** a workflow of expert roles (PM, architect, UI designer, tech lead, scrum master, developers, QA, DevOps). Each writes a document such as a PRD, architecture, review or test report, and an independent verifier checks it. You can run one stage, for example "use Boss to review the current branch", or the whole pipeline.
  - **Checked before installing:** the installed folder holds only instructions, role prompts, templates and one read-only script (`check-artifacts.mjs`, which reads files and nothing else). The plugin ships **no hooks**, so nothing runs automatically on every command. The hooks in the repo's own `.claude/settings.json` are for developing Boss itself. They include an automatic "WIP checkpoint" commit, which would break our commit rules, and they were not installed. Boss's own rules say it asks before pushing, opening pull requests or deploying.
  - **Not included in this copy:** the `/boss:review`-style slash commands and the named Boss subagents, which only a real plugin install registers. The skill still works when asked in words ("use Boss to ..."). For the full plugin, run `/plugin marketplace add echoVic/boss-skill` and then `/plugin install boss@boss-skill` in a Claude Code chat.
  - Start a new session (or reload) for it to show up. The app is still running (`/api/health` 200). This install changed nothing in the project.
- **Owner answers (recorded by the project planner):** website and Node.js backend run on the owner's web hosting plan; product photos are stored on that hosting; in-store payment methods still to confirm (POS keeps all methods, switchable in settings). Added the `/boss` working rule and Next steps item 8 (production database on the hosting).
- **Owner answers (recorded by the project planner):** the hosting provides MySQL, so production uses MySQL and Task 13 is done before go-live (Next steps item 8). Boss documents in `.boss/` are committed to GitHub.
- **Started Next steps item 1 (staff login, roles and API conventions) with Boss.** Feature folder: `.boss/staff-login/`. Boss stages, in order:
  1. `pm`: a PRD with acceptance scenarios, from item 1.
  2. `architect`: the design.
  3. `dev`: test-first implementation.
  4. `review`: a Tech Lead code review of the change.
  5. `qa`: testing, with a report.

  Each stage is checked by Boss's checker script and an independent verifier before the next one starts. Skipped: Boss `ui` (the shared design direction is the next step, item 2, and `/unslop` is run on the login and staff pages now), `tasks` (the feature is small enough for the architecture's task list), and `ship` (no deployment yet; pushing follows the working rules). A summary of each stage follows below.
- **Boss `pm` stage: verified** (`.boss/staff-login/prd.md`, results in `.boss/staff-login/verification.md`). The PRD sets 14 requirements, each with test scenarios:
  - sign in, sign out and "who am I", with a login cookie, a limit on failed logins, and no message that reveals whether an email exists;
  - checks of the staff member's role on every protected request, using the table of who may do what;
  - a protected `/admin` area with a login page and a menu that shows only what that role may use;
  - an ADMIN-only Staff page for adding staff, changing roles, and deactivating and reactivating accounts. The last active admin can never be removed. Deactivation and role changes take effect at once;
  - the shared API rules: one error format, input validation, money in paisa and times in UTC.

  Not included: password reset by email, customer accounts and the payment verification queue. Checks: the checker passed 6 of 6 rules. The first independent verifier failed one item: the summary's priority line did not match the requirements table. The PM agent corrected that one line, and a second, fresh verifier passed every item. Six owner questions with defaults are under "Questions and answers". Next: the `architect` stage.
- **Boss `architect` stage: verified** (`.boss/staff-login/architecture.md`). The design keeps the current layers:
  - **Sessions:** a signed login token (JWT, 8 hours) is kept in a cookie that page scripts cannot read. On every protected request the server reads the staff record, so deactivation and role changes take effect at once.
  - **Access:** one table on the server says which roles may use each area. The admin menu uses that same table, so the server and the menu always agree.
  - **Errors and input:** one error format for the whole API, and one validation step for the body, query string and path parameters.
  - **Last active admin:** demoting or deactivating an admin is checked inside a transaction, so two admins demoted at the same moment cannot leave the shop with no admin. A test covers this.
  - **New:** an `active` field on staff accounts. Existing accounts get it when `npm run db:push` runs. One new library: `jose`, which signs the tokens; the cookie reader and the login limit are a few lines of our own. Two new settings: `NODE_ENV` and `TRUST_PROXY`. `JWT_SECRET` must be at least 32 characters.

  Points for later:
  - On the hosting, the website and the API must share a domain or subdomain for the login cookie to work.
  - `TRUST_PROXY` must be set when the site goes live.
  - The last-admin check needs a small change for MySQL (Task 13).
  - The login and staff pages have no automated browser tests yet. QA checks them by hand, and the Playwright smoke test (Next steps item 7) comes later.

  Checks: the checker passed 4 of 4 rules. The first verifier failed one item: validation did not cover the query string. The architect fixed it, and a fresh verifier passed every item. Next: `dev`, in the seven-task order in section 9 of the architecture.
- **Boss `dev`, task 1 of 7: error format and validation** (written by the Boss backend agent, test first; I reviewed the diff and re-ran the checks).
  - Every error from the API now has one shape: `{ "error": { "code", "message", "details" } }`. Stock errors map to 400, 404 or 409, unreadable JSON gives 400, and unknown routes give 404 `NOT_FOUND`. Any other failure gives a plain 500 that never shows internal details.
  - A `validate()` step checks the body, query string and path parameters before a route runs, and lists each bad field.
  - The API rules (money in paisa, times in UTC, lists as `{ items }`) are written at the top of `kanung-backend/src/lib/app-error.ts`.
  - The health check's "database down" answer (503) now uses the same error format. The status box on the pages still shows "Database: disconnected" in that case.
  - Checks: typecheck and lint pass, and 52 backend tests pass (14 new). The frontend build passes. The running app: `/api/health` 200 with `database: connected`, an unknown route returns the new 404 body, and `/admin` returns 200.
- **Boss `dev`, task 2 of 7: staff accounts in the database** (backend agent, test first; I reviewed and re-ran the checks).
  - Staff accounts have a new `active` field, which defaults to active. Deactivated staff keep their history.
  - `prisma/indexes.ts` marks existing accounts as active when `npm run db:push` runs.
  - New `src/repositories/user.repository.ts` holds all database access for staff accounts. Only the login lookup ever reads the password hash, and every other read leaves it out.
  - `lockActiveAdmins` is the building block for the "last active admin" rule.
  - `inTransaction` moved to its own file (`src/repositories/transaction.ts`). The stock code works the same way.
  - Checks: typecheck and lint pass, and 59 backend tests pass (7 new). One new test checks that an account stored without the field reads as active after the backfill; I broke the backfill on purpose and it failed.
  - **Your database:** stopped the dev servers (they lock the Prisma engine file) and ran `npm run db:push`. The admin account now has `active: true`. Products 6, variants 26, movements 24, users 1: nothing else changed. After pulling on another machine, run `npm run db:push` once.
  - **App run:** restarted `npm run dev`. `/api/health` 200 with `database: connected`, and `/`, `/admin` and `/admin/pos` return 200. It is running.
- **Boss `dev`, task 3 of 7: sign in, sign out and role checks** (backend agent; I reviewed the security code and re-ran the checks).
  - New endpoints:
    - `POST /api/auth/login` signs in and sets a `kanung_session` cookie for 8 hours. Page scripts cannot read the cookie, and it is sent only over HTTPS when the site is live.
    - `POST /api/auth/logout` signs out. It is safe to call twice.
    - `GET /api/auth/me` returns the signed-in staff member and the areas their role may use.
  - Wrong passwords and unknown emails get the same answer in the same time, so nobody can find out which emails have accounts.
  - After 5 failed tries in one minute, the same email from the same computer is blocked until the minute is up. The answer says how many seconds to wait.
  - Every protected request reads the account again. A deactivated or changed account is stopped or limited at once. An expired, changed or forged cookie gets "please sign in".
  - One table on the server lists which roles may use each area: `requireRole(...)` checks it, and the menu will use it.
  - New library `jose` (6.3.1) signs the login tokens. It adds no new security warnings: `npm audit --omit=dev` still shows only the 4 known Prisma ones.
  - New settings in `.env.example`: `NODE_ENV=development` and `TRUST_PROXY=false` (set this on the hosting, see the architecture). `JWT_SECRET` must be at least 32 characters. Yours has 43 (I checked the length only), so your `.env` needs no change. The two new settings have safe defaults when they are missing.
  - Tests: 111 pass (52 new). They cover every login and session scenario in the PRD and the full role table: each role is checked as allowed and as refused for every area.
  - Checks: typecheck, lint and the build pass.
  - **App run:** restarted `npm run dev`. Results:
    - `/api/health` returns 200.
    - `/api/auth/me` without a cookie returns 401 `UNAUTHENTICATED`.
    - A wrong login returns 401 `INVALID_CREDENTIALS`, and a login with bad input returns 400 with the field list.
    - Logout returns 204, and all three pages return 200.
    - I could not sign in as your admin, because I do not use your password. A test proves that the seed admin can sign in.
- **Boss `dev`, task 4 of 7: Staff API** (backend agent; I reviewed the code and re-ran the checks). These routes are for the ADMIN only. Other roles get 403, and requests without a login get 401.
  - `GET /api/staff` lists all staff, oldest first.
  - `POST /api/staff` adds a staff member with a name, email, password (8 to 128 characters) and role. An email that is already used, in any letter case, gives 409 `EMAIL_TAKEN`.
  - `PATCH /api/staff/:id` changes the role and deactivates or reactivates the account. A deactivated person is signed out on their next click and cannot sign in again.
  - **Last active admin:** demoting or deactivating the only active admin gives 409 `LAST_ADMIN`. A test demotes two admins at the same moment, 25 times over: each time exactly one change goes through and one admin stays active. When the guard was swapped for a plain count, the test caught both changes going through.
  - Tests: 148 pass (37 new). Typecheck, lint and the build pass.
  - **App run:** the running app picked up the change. `/api/health` returns 200, `/api/staff` without a login returns 401, and `/admin` returns 200.
- **Boss `dev`, task 5 of 7: login page and protected admin area** (frontend agent; I reviewed the code and re-ran the checks).
  - New page `/admin/login`:
    - Email and password fields, with clear messages for empty fields or a wrong login.
    - When the login limit is hit, the button stays disabled with a countdown.
    - The password field is cleared after an error.
    - After signing in, you go back to the page you first asked for.
  - Everything under `/admin` now needs a login. Visitors who are not signed in are sent to the login page. If the server cannot be reached, the page says so and has a Retry button.
  - The admin header shows the store name, your name and role, and a Logout button. The menu shows only what your role may use, taken from the server's role table. Opening a page your role may not use shows a "no access" page.
  - The pages for later tasks (Stock, Products, Orders, Reports, Payments, Appearance, and Staff until task 6) show "coming soon".
  - The browser never stores the login token. It is only in the cookie, which page scripts cannot read.
  - Checks: typecheck, lint and the frontend build pass. The running app serves `/admin/login`, `/admin`, `/admin/staff` and `/` (200).
  - Not yet done: clicking through the pages in a real browser for each role. That is part of the QA stage. The frontend has no automated tests yet (see the architecture summary).
- **Boss `dev`, task 6 of 7: Staff page** at `/admin/staff`, for the ADMIN only (frontend agent; I re-ran the checks).
  - A table lists every staff member with their name, email, role, status and the date added, shown in local time. Your own row is marked "(you)".
  - The form adds a staff member. Problems are shown next to the field concerned, including "email already used".
  - On each row you can change the role and deactivate or reactivate the account. Deactivating asks you to confirm first.
  - If the change would leave no active admin, the page says "At least one active administrator is required" and keeps the old value.
  - Checks: typecheck, lint and the frontend build pass, and the running app serves the page (200).
  - Not yet done: clicking through it in a browser. That happens in QA.
- **Boss `dev`, task 7 of 7: `/unslop` on the login page, the Staff page and the admin header.** The audit found only light problems, so I ran the skill's polish mode: I fixed what the audit found and did not redesign anything. The real design direction is Next steps item 2.
  - **Found and fixed:**
    - Headings were heavy bold. They are now one step smaller and semibold.
    - Focus rings used a blue that appeared nowhere else. They now use the same dark ink as the main button.
    - All the greys now come from one warm grey scale (Tailwind `stone`), instead of cool grey mixed with blue and yellow.
    - Corners on fields and buttons were 4px. They are now 8px, and the login card is 16px.
    - The active menu item was a solid black block. It is now a light grey box with a thin outline.
    - The login form sat in the top-left corner without the store name. It is now a centred card with "KANUNG" above the title.
    - "Logout" is now "Sign out", to match "Sign in". "..." is now "…". Short hints lost their trailing full stop.
    - Dates and the countdown use figures of equal width, so the numbers do not jump as they change.
    - Hover changes now fade instead of jumping.
    - Table rows have more space, and deactivated accounts are shown in grey.
  - The shared button, field and message styles live in `kanung-frontend/src/lib/ui.ts` until the shared UI components (Next steps item 2) replace them. The placeholder pages inside the admin area use the same headings and greys, so the area looks the same throughout.
  - Checks: typecheck, lint and the frontend build pass. I took a screenshot of `/admin/login` with headless Chrome: a centred white card on a light warm-grey background, a dark button, nothing else on the page. The Staff page needs a signed-in session, so its screenshot is part of QA.
  - Not done on purpose: no new colours, fonts or images. The look is still neutral and could belong to any shop. The design direction step will give it the store's own character.
- **Boss `dev` stage check** (independent verifier, results in `.boss/staff-login/verification.md`):
  - Typecheck, lint, all 148 tests and the build pass.
  - Every task has its tests, and the security points are correct in the code: the password hash never leaves the server, the cookie settings are right, and so are the login limit, the last-admin guard and the fresh account read on every request.
  - **One item failed:** "no known high-severity vulnerabilities". These are the same 4 Prisma tool issues as before, not new ones. I asked you about it under "Questions and answers".
  - Not yet checkable: the pages in a real browser (QA does this next) and the order in which tests and code were written.
  - Next: the Boss `review` stage (code review of the whole change).
- **Boss `review` stage: verified** (`.boss/staff-login/code-review.md`). The Tech Lead read the whole change (49 files) and **approved it with conditions**: no blockers, 1 major finding and 5 minor ones.
  - **Major:** many wrong-password attempts sent at the same moment could all get past the "5 failures per minute" limit, because each attempt was counted only after the slow password check. This is being fixed now.
  - **Minor, being fixed now:**
    - If two admins edit the same person at the same moment, one change could undo the other.
    - The MySQL caveat in the last-admin check was not marked in the code.
    - `TRUST_PROXY=true` would let anyone pretend to be a new computer and dodge the login limit.
    - An admin who changes their own role keeps an out-of-date menu until they reload.
  - **Minor, not fixed (your decision):** reactivating an account within 8 hours makes its old login cookies work again. This adds to question Q-3: closing it needs the same small "session version" change that would make logout end copied cookies. Default: accepted, like Q-3.
  - **Accepted risk, nothing to change now:** login tries with made-up emails still do the slow password check (so nobody can tell which emails exist), and they are not limited by email. A flood of them could slow the server. The hosting setup can limit this later.
  - Checks: the checker failed once because the verdict line named two verdicts. The verifier failed once because one changed file (`package.json`) was missing from the list of reviewed files. Both were corrected by the Tech Lead, and a fresh verifier then passed every item.
- **Review findings fixed** (backend agent, tests written first where possible; I reviewed the diff and re-ran the checks):
  - **Login limit under parallel attempts:** each attempt is now counted as soon as it arrives, before the password check. A new test sends 10 wrong passwords at the same moment: at most 5 are checked and the rest get "too many attempts". Before the fix, all 10 were checked. A correct password on a deactivated account still does not count as a failure.
  - **Two admins editing the same person:** only the field that was changed is saved, so a role change and a deactivation made at the same moment no longer undo each other.
  - **MySQL caveat:** marked in the code at `lockActiveAdmins`, for Task 13.
  - **`TRUST_PROXY`** now accepts only `false` or a number of proxies (for example `1`). `true` is refused because it would let a visitor fake a new address. `.env.example` explains this. Your `.env` does not set it, so nothing changes for you.
  - **Own role change:** after an admin changes their own role or status on the Staff page, the menu and access update at once.
  - Checks: typecheck, lint, 152 tests (4 new) and the build pass. The running app answers `/api/health` with 200.
  - Next: the Boss `qa` stage, which includes clicking through the pages in a real browser for each role.
- **Test coverage measured, and a QA bug fixed** (found by the Boss QA run, recorded below):
  - Added `@vitest/coverage-v8` 5.1.2, a development tool only, plus `npm run test:coverage -w kanung-backend`. Results for the backend code: lines 97%, statements 96%, branches 89%, functions 97%. Boss asks for at least 70%. The frontend still has no tests (architecture Risk 5).
  - Fixed BUG-001 (P3): the focus ring on text fields was too faint to see. It is now a solid dark line, like the buttons have. QA checked it again in Chrome.
  - Restarted `npm run dev`, because installing the tool needed the servers stopped. `/api/health` returns 200, and `/admin/login`, `/admin` and `/admin/staff` return 200. The app is running.
- **Boss `qa` stage** (`.boss/staff-login/qa-report.md`):
  - **Automated checks:** typecheck, lint and the build pass. `npm test` passes 152, with none failing or skipped: 38 unit tests and 114 database tests. Backend coverage is 97% of lines.
  - **Browser test:** QA clicked through the feature in Chrome on a **separate test copy** of the app: its own in-memory database and its own ports (4100 and 5174). Your database and your running app were not touched. It seeded one user per role plus one deactivated user and made 72 checks, which all work. The 2 first-run failures were timing errors in the test script, and a focused re-run showed both features working. Checked:
    - signed-out visitors are sent to the login page, and after signing in they land on the page they first asked for;
    - empty fields, a wrong password and a deactivated account each show the right message;
    - 6 wrong attempts start the countdown;
    - each role sees exactly its own menu, and 17 forbidden role/page pairs show "no access";
    - sign out works, and the Back button does not get past it;
    - on the Staff page: add a person, the "email already used" check (in any letter case), role changes, deactivate after a confirmation, and reactivate;
    - the last-admin message appears, and a deactivated admin's open page is signed out on their next action;
    - a name containing HTML is shown as plain text;
    - the keyboard focus can be seen, and the login page works at phone width.
  - **Bugs:** none serious (no P0, P1 or P2). One P3, the faint focus ring, is fixed (see the entry above).
  - **Screenshots** (on this computer, not in the repo), in `C:\Users\NABRAJ\AppData\Local\Temp\claude\s\607035915571\scratchpad\qa\`: `01-login.png`, `04-admin-menu.png`, `05-cashier-menu.png`, `06-no-access.png`, `07-staff-page.png`, `09-last-admin.png`, `11-login-375.png` and others.
  - **Boss test gate: 4 of 5 met.** The missing item is a browser test committed to the repository, so that CI repeats it. I asked whether Next steps item 7 can cover it. Until you answer, QA is recorded as "not verified" for that one item. The QA checker passed 6 of 6 rules after a wording fix. The verifier asked for three corrections to the report (test mix, commit number, the question had to be in the log), and they were made.
  - Not checked in the browser: the "cannot reach the server" page, an expired 8-hour session, two tabs where one signs out, the Staff page at phone width, and browsers other than Chrome.
- **Next steps item 1 is done, and I am stopping here for your review.** Summary of Boss for this feature (all in `.boss/staff-login/`):
  - `pm`: verified.
  - `architect`: verified.
  - `review`: verified (approved with conditions; the conditions are fixed).
  - `dev`: not verified, only because of the 4 old Prisma tool warnings.
  - `qa`: not verified, only because of the missing committed browser test.

  Both items wait for your answer under "Questions and answers", together with the six login choices (Q-1 to Q-6, which have defaults). **To try it:** open http://localhost:5173/admin/login and sign in with your seed admin email and password (from `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` in `kanung-backend/.env`). Then add staff on the Staff page and sign in as them in a private window to see each role's menu. Next in line after your review: Next steps item 2 (design direction with `/unslop`, design tokens and shared UI components).
- **Review (project planner, after staff login):** CI passed on the last commit (`fc406c8`, run #19). Added recommended answers to the e2e-test and Prisma-audit questions and to Q-1 to Q-6 (main one: fix copied/old cookies now with a session version instead of accepting them). Updated Next steps: item 1 done, new item 1b (login follow-ups and the first Playwright test), item 9 go-live checklist (TRUST_PROXY, login limit across processes).
- **Owner accepted the recommended answers** (2026-12-12). All questions are marked ANSWERED:
  - Q-1 to Q-6 are built in Next steps item 1b.
  - The Prisma audit warnings are a known risk until Task 13.
  - The browser test for staff login is waived; the Playwright smoke test is built in 1b.
  - In-store payments: all methods, each switchable in settings.

  In `.boss/staff-login/verification.md` the `dev` and `qa` stages are now marked WAIVED, with the owner's words. The "Open decisions" section now points to the answers.
- **Started Next steps item 1b (login follow-ups) with Boss.** Feature folder: `.boss/login-followups/`.
  - Stages: `architect`, then `dev`, `review` and `qa`. Each is checked by the checker and an independent verifier.
  - Skipped: `pm`, because the requirements are already written in 1b and in the accepted answers to Q-1 to Q-6, so the architect works from those. Also skipped: `ui` (item 2), `tasks` (small change) and `ship`.
  - `/unslop` is run on the two new password screens.
- **Boss `architect` stage for 1b: verified** (`.boss/login-followups/architecture.md`). There was no PRD, so the architect restated 1b and your accepted answers as 11 requirements (L-1 to L-11), each with a check. Decisions:
  - **Ending sessions:** every account has a session number, which is also stored in its login cookie. Signing out, deactivating, reactivating, a role change and any password change raise the number, so older cookies stop working, including copies and other devices. A deactivated account still gets the "account disabled" message, as before. Signing out on one till signs that person out on every device; this is accepted.
  - **Password changes:**
    - The ADMIN can set a new password for another staff member (not for themselves). That ends the person's sessions, and they must choose their own password at the next sign-in.
    - Everyone gets a "Change my password" page, which asks for the current password.
    - New staff and the seed admin must change their password at first sign-in. Your existing admin account is not forced to.
    - Until the password is changed, every other admin action is refused on the server, not just hidden.
  - **Common passwords:** a built-in list of about 30, including the shop name and versions with digits added. No new library.
  - **POS:** MANAGER may open the POS. Payments stay with CASHIER and ADMIN.
  - **Playwright smoke test:**
    - The test runs on its own in-memory database with ports 4100 and 5174, never your database. CI gets a separate job for it.
    - The test walks through: the admin signs in, changes their password, adds a cashier and signs out; the cashier signs in, changes their password and sees only POS and Payments; then they sign out.
    - New development tool: `@playwright/test`.
  - **After this is deployed:** everyone signs in once more. After every local `npm run seed`, the seed admin must change its password again.
  - Checks: the checker passed 4 of 4 rules. The independent verifier needed three rounds:
    - Round 1 found that the session number was checked before "account disabled", which would have changed the existing error for deactivated accounts. It also found a check QA could not test as written.
    - Round 2 found two contradictions inside the document.
    - Round 3 passed every item.

  Next: `dev`, 11 tasks in order.
- **1b `dev`, task 1 of 11: data fields** (backend agent, tests first; I re-ran the checks).
  - Staff accounts get a session number (`sessionVersion`) and a "must change password" flag (`mustChangePassword`). The flag is visible in staff lists; the session number never leaves the server.
  - New database helpers end a person's sessions and set a password.
  - Checks: typecheck and lint pass, 157 tests pass (5 new).
  - **Your database:** I stopped the dev servers and ran `npm run db:push`. Your admin now has session number 0, and the flag is off, so you are not forced to change your password. Products 6, variants 26, movements 24: unchanged.
  - The app was restarted with `npm run dev`. Its check is recorded with task 2.
- **1b `dev`, task 2 of 11: signing out really ends the session** (backend agent, tests first; I reviewed `requireAuth` and re-ran the checks).
  - The login cookie now carries the session number. Every request compares it with the account. A deactivated account still gets "account disabled" first, as before.
  - Signing out raises the number, so a copied cookie and the person's other devices stop working too. Signing out without a valid cookie still just clears it.
  - Sign-in and "who am I" now also say whether the person must change their password.
  - Old cookies without the number are refused, so everyone signs in once more after this update.
  - Checks: typecheck and lint pass, 167 tests pass (10 new).
  - **App run:** the running app picked up the change. `/api/health` returns 200, sign-out returns 204, and a fake cookie gets 401 "please sign in".
- **1b `dev`, task 3 of 11: staff changes end that person's sessions** (backend agent, tests first; I re-ran the checks).
  - When the ADMIN changes someone's role, deactivates them or reactivates them, that person's old login cookies stop working.
  - This closes the review finding that a reactivated account brought old cookies back to life.
  - Saving without a real change, or a change refused because it would remove the last admin, keeps their session.
  - An admin who changes their own role is signed out and signs in again with the new role. The design accepts this.
  - Checks: typecheck and lint pass, 173 tests pass (6 new). The test with two admins demoted at once passed 3 extra runs. The running app answers `/api/health` with 200.
- **1b `dev`, task 4 of 11: very common passwords are refused** (backend agent, tests first; I re-ran the checks).
  - New `src/lib/password-policy.ts` has a built-in list of 30 common passwords, including `kanung`, `nepal` and `kathmandu`. The check ignores letter case and also catches the same word with digits or symbols added at the end, for example `Kanung@123` or `password123!`.
  - Adding staff with such a password gives "This password is too common. Choose another." next to the password field. The new password screens (tasks 6 and 7) use the same rule.
  - Existing passwords still work at sign-in.
  - Not caught, on purpose: swapped letters such as `p4ssword`. The list can grow later.
  - Checks: typecheck and lint pass, 195 tests pass (22 new). The running app answers `/api/health` with 200.
- **1b `dev`, task 5 of 11: new staff must change their password before using the back office** (backend agent, tests first; I re-ran the checks and read the diff).
  - Staff added on the Staff page, and the admin created by `npm run seed`, start with "must change password" turned on.
  - Until they change it, every back-office request answers 403 "Please change your password first." They stay signed in. Only "who am I" (`/api/auth/me`) still works; the change-password route (task 7) will too.
  - Order of checks: an old or ended session still gets 401 first. The 403 only applies to a valid session.
  - The owner's current admin account is not affected (its flag is off). Re-seeding would turn it on.
  - Gap until task 9: someone added on the Staff page today can sign in but sees errors, because the change-password screen does not exist yet.
  - Checks: typecheck and lint pass, 197 tests pass (2 new, 2 updated). The running app answers `/api/health` with 200.
- **1b `dev`, task 6 of 11: an admin can set a new password for a staff member** (backend agent, tests first; I re-ran the checks and read the diff).
  - New route `PUT /api/staff/:id/password`, for admins only. The new password follows the same rules (8 to 128 characters, not a common password).
  - It signs the member out everywhere, and at their next sign-in they must choose their own password. The old password stops working.
  - An admin cannot use it on their own account ("Use Change my password for your own account."). Changing your own password needs the current one (task 7).
  - Unknown staff gives "Staff member not found."
  - The Staff page gets the button in task 9.
  - Checks: typecheck and lint pass, 209 tests pass (12 new). The running app answers `/api/health` with 200.
- **1b `dev`, task 7 of 11: staff can change their own password** (backend agent, tests first; I re-ran the checks and read the diff).
  - New route `POST /api/auth/password`, which needs the current password and a new one. It also works for someone who must change their password; that and "who am I" are the only two.
  - Wrong current password: "Current password is incorrect" next to that field, and nothing changes. After 5 wrong tries in a minute, the 6th is refused with the same "wait and try again" message as sign-in. That limit is separate from sign-in, so it does not lock the person out of signing in.
  - The new password follows the usual rules and cannot be the same as the current one.
  - On success this browser stays signed in, every other device is signed out, and the "must change password" flag turns off.
  - Checks: typecheck and lint pass, 218 tests pass (9 new). The running app answers `/api/health` with 200.
- **1b `dev`, task 8 of 11: managers can use the POS** (backend agent, tests first; I re-ran the checks and read the diff).
  - A manager can now open the POS, as the owner agreed. Taking payments stays with admins and cashiers.
  - The back-office menu gets its list of sections from the server, so a manager's menu now shows POS without any frontend change.
  - The POS screen itself does not exist yet (Task 7). This was checked with the same role check the real POS will use.
  - Checks: typecheck and lint pass, 219 tests pass (1 new, 3 updated). The running app answers `/api/health` with 200.
- **1b `dev`, task 9 of 11: password screens in the back office** (frontend agent; I re-ran the checks and read the diff).
  - New page "Change password" at `/admin/password`, with fields for the current password, the new one and a confirmation. A "Change password" link sits next to "Sign out" in the header.
  - Someone who must change their password is sent to that page and sees "Choose a new password before you continue." Any other page brings them back to it. After the change they land on the dashboard with "Your password was changed."
  - Staff page: every row except your own has "Set new password". It opens a password field under the row with Save and Cancel. The status column shows "Must change password" where that applies.
  - `/unslop` (polish mode) on both password screens found no slop. It fixed one defect: in the Staff page reset row, Save and Cancel were shorter than the password field and out of line with it; they now match its height and top edge.
  - Known: after too many wrong tries, the change-password screen shows the sign-in wording ("Too many failed sign-in attempts…"). Someone who must change their password still sees the menu, but every link leads back to the password page.
  - Not yet tried by clicking in a browser, because that would need test accounts in the owner's database. Task 10 adds a Playwright browser test against a throwaway database that walks through it.
  - Checks: typecheck, lint and the frontend build pass, the 219 backend tests pass, and the pages load (200). The running app answers `/api/health` with 200.
- **1b `dev`, task 10 of 11: browser smoke test with Playwright, locally and in CI** (QA agent; I ran it again myself).
  - `npm run e2e` starts its own throwaway database, an API on port 4100 and the website on 5174, then drives Chrome through the main path:
    1. The seed admin signs in and is sent to "Change password". `password123` is refused as too common, then a real change lands on the dashboard.
    2. The admin adds a cashier, whose row shows "Must change password", then signs out.
    3. The cashier signs in, must change their password, and then sees exactly POS and Payments in the menu. The Staff page shows "You do not have access".
    4. After signing out, `/admin` goes to the login page.
  - It never touches the owner's database or the running app on 4000 and 5173, and it leaves nothing running afterwards.
  - This also covers the click-through that task 9 could not do: it passed with no app bugs found.
  - CI has a new `e2e` job next to the existing one, which installs Chromium and saves the report if the test fails.
  - Installed `@playwright/test` 1.66 at the root (dev only). I stopped the dev app for the install and started it again. `npm audit` still shows only the 4 known Prisma CLI findings the owner waived.
  - Checks: typecheck and lint pass, 219 tests pass, and the e2e test passes (1 test, 44 s for the whole run including startup). The running app answers `/api/health` with 200.
- **1b `dev`, task 11 of 11: setup guide updated.** `SETUP_GUIDE.md` step 6 now says:
  - the seed admin must choose a new password at first sign-in, and every `npm run seed` starts that again;
  - after pulling new code, run `npm install` and `npm run db:push` with the dev app stopped;
  - how to run `npm run e2e` and what it needs (Google Chrome).
  - With this, all 11 dev tasks of 1b are done. Next come the Boss checks: verifying the dev stage, then code review, then QA.
- **1b `dev` stage verified: PASS** (independent verifier; it re-ran every check itself).
  - Typecheck and lint pass, 219 tests pass, and the browser test passes. CI is green on `a64c105`, including the new `e2e` job's first run. The `f30fe28` run was cancelled because the next push replaced it.
  - L-1 to L-10 pass, each with the code and test that prove it.
  - L-11 (`/unslop` on the two password screens) cannot be checked from the repo. The only record is my log entry for task 9. The owner can look at "Change password" and the Staff page reset row to confirm.
  - Not covered in a browser: the manager's menu. The role tests cover it.
  - Results are in `.boss/login-followups/verification.md`. Next: code review.
- **1b `review` (Boss code review): approved, verified PASS.** The review is in `.boss/login-followups/code-review.md`. It found nothing critical or major and 3 minor points:
  - **m-1:** someone who must change their password, with two tabs open, changes it in one tab. The other tab keeps sending them back to the password page until reloaded.
  - **m-2:** if an admin resets a member's password at the same moment the member changes their own, the member's change can land last. They then keep their own password and their session, and the "must change password" flag ends up off. The design said no old session survives that race; that is not true for this one case.
  - **m-3:** the browser test files are not type-checked or linted, only compiled when the test runs.
  - Plan: fix m-1 and m-2 now, one commit each. Leave m-3 as a noted shortcut, because Playwright already fails the run if those files do not compile.
- **Review m-1 fixed: a second tab no longer stays stuck on "Change password"** (frontend agent; I read the diff).
  - While a password change is pending, the back office asks the server again whenever the tab gets focus. If the password was already changed in another tab, the redirect stops.
  - The check runs quietly in the background, so anything already typed in the form stays.
  - Checks: typecheck, lint and the frontend build pass. Not tried with two real tabs.
- **Review m-2 fixed: an admin's password reset can no longer be undone by a change made at the same moment** (backend agent, tests first; I re-ran the checks and read the diff).
  - "Change my password" now saves only if nobody ended the member's sessions after the request began, through an admin reset or a sign-out elsewhere. Otherwise the change is refused and the member is sent to sign in again. The admin's password and the "must change password" flag stay.
  - One case is left uncovered, on purpose: an admin resetting to exactly the member's current password.
  - Checks: typecheck and lint pass, 221 tests pass (2 new; one replays the race with a real admin reset in the middle). The running app answers `/api/health` with 200.

## Next steps (updated after staff login, 2026-12-12)

Review of the work since Task 2: the replica set check, the in-memory test database (with the `kanung_test` safety guard), CI, and the stock service are all done well. The stock service matches the plan: conditional updates that never go below zero, transactions with a retry on write conflicts (`P2034`), all-or-nothing reservations, and tests for simultaneous sales of the last item. Keeping the 4 dev-only Prisma CLI advisories is the right call, since the only fix is Prisma 7, which has no MongoDB support. Done from the previous list: items 1 to 5.

Do these next, in order:

1. ~~Staff login and roles, with the shared API conventions~~ **Done** (2026-12-12; CI run #19 on `fc406c8` passed). Planner review: good structure (user re-read on every request, last-admin guard, rate-limit race fixed, 152 tests, 97% backend line coverage, Boss PRD/architecture/review/QA in `.boss/staff-login/`).
1b. **Login follow-ups (small, do next, before the design work):**
   - `sessionVersion` on `User`, checked on every request and increased on logout, deactivate, reactivate, role change and password changes (closes Q-3 and the reactivation issue).
   - ADMIN "Set new password" for a staff member (Q-2), "Change my password" for everyone, and `mustChangePassword` at first sign-in (Q-6).
   - Refuse very common passwords (Q-1).
   - MANAGER can open the POS; payment verification stays CASHIER and ADMIN (Q-5).
   - **Playwright smoke test in the repository and in CI:** sign in as admin, open the Staff page, add a CASHIER, sign in as that cashier, check the menu, sign out. Run it against the in-memory test database, never the owner's.
   - Run `/unslop` on the two new password screens.
2. **Set the design direction with `/unslop`, before any other screen.** Choose fonts, colour palette, spacing scale, buttons, inputs, cards and tables. Save them as design tokens (Tailwind theme + CSS variables) and as the values of the seeded default theme, so the storefront, admin and POS share one look and Task 10's editor later edits the same values. Build a small set of shared components (Button, Input, Select, Card, Table, Badge, Modal, Toast) in `kanung-frontend/src/components/ui/` and use them everywhere. Write the chosen direction in this log in a few lines.
3. **Task 4 (adding products) and Task 5 (same-name products).** Photos: use the local-disk storage interface described under the photo question until the owner decides. Generate `productCode` and SKUs on the server. Run `/unslop` on the product form.
4. **Task 6 (storefront listing and product detail)**, showing `availableQuantity`, not `stockQuantity`. Run `/unslop` on every page.
5. **Task 7 (checkout)**, including the reservation-expiry timer left over from Task 3. Recommended rule for the bank-transfer question (owner can override): **once the customer uploads payment proof, the reservation no longer expires**, because the customer has paid and is waiting on the shop. Instead, show orders waiting for verification longer than 24 hours as "overdue" on the cashier's queue and the admin dashboard. Orders with no proof uploaded still expire after `reservationHours`. Run the timer every few minutes with a lock so two server processes never release the same orders twice.
6. **Add a production-dependency audit to CI:** `npm audit --omit=dev --audit-level=high`, so a known vulnerability in code the website actually runs fails the build. Dev-only advisories (like the Prisma CLI ones) stay visible but do not fail it.
7. **Extend the Playwright smoke test (started in 1b) once the first storefront page exists:** open `/`, see a seeded product. Run it in CI. Extend it with each later task, as listed in Task 12.

8. **Production database: MySQL on the owner's hosting (decided by the owner, 2026-12-12).** The hosting plan provides MySQL, so **Task 13 (move to MySQL) must be done before the site goes live**; the shop never runs MongoDB in production. MongoDB stays for local development until Task 13. Until then, keep new code MySQL-friendly: all database access in `repositories/`, no MongoDB-only queries or nested documents that are queried, JSON only for theme/layout data. Plan Task 13 for after Task 7 (checkout), so the switch happens before real orders exist; a fresh MySQL schema plus the seed is enough if there is no real data yet. Still to find out from the hosting control panel and write in this log: Node.js version available, whether a long-running Node app and cron jobs are allowed (needed for the reservation-expiry timer, item 5; if not, a cron job calls a protected API route), MySQL version, and SSH access.

9. **Go-live checklist (start it now, add to it as you go; keep it in `SETUP_GUIDE.md` or a new `DEPLOY.md`):**
   - Set `TRUST_PROXY` on the hosting so the login limit sees real visitor IPs.
   - **Login limit across processes:** it is kept in memory, and hosting Node apps (for example Passenger on cPanel) can run more than one process. Before go-live, either store login attempts in the database (a small table with an expiry, which also works on MySQL) or confirm the hosting runs exactly one process. Recommendation: database.
   - Strong `JWT_SECRET`, `NODE_ENV=production`, `Secure` cookies (HTTPS on), `UPLOAD_DIR` outside the app folder, database and uploads backups.
   - MySQL in place (Task 13) and the seed admin's password changed after first sign-in.

Owner's open question (in-store payment methods) does not block items 1 to 5. Keep using the recommended defaults and note them in the Log.

## Suggested improvements / next tasks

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
