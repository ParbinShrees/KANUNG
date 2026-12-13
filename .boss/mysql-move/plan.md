# MySQL move — short plan (lean, 2026-12-13)

Written inline rather than through the Boss pipeline (which dispatches subagents): the
working rules say no subagents, and to use `/boss` here only for a short planning pass.

## Scope

Move the Prisma datasource from MongoDB (local dev) to MySQL (Task 13), kept to what is
useful before go-live. There is no real customer data yet, so no one-off copy script is
needed now — that only matters once there is production data to carry over.

## What changes

1. **Schema** (`prisma/schema.prisma`): datasource `mongodb` → `mysql`. Every id and
   foreign key drops `@map("_id")` / `@db.ObjectId` (plain `String @default(cuid())`
   ids). `Variant.barcode` becomes a plain `@unique` — MySQL already allows many NULLs
   under a unique column, so the Mongo-only partial-index workaround goes away.
2. **Migrations**: Mongo used `prisma db push` (schemaless). MySQL needs real migrations
   (`prisma migrate dev`), checked into `prisma/migrations/`.
3. **`prisma/indexes.ts`**: its three jobs were Mongo schema-less backfills (old records
   missing a newly-added field) and the barcode partial index. None apply to a fresh
   MySQL table with real columns and defaults, so the file is removed.
4. **`repositories/transaction.ts`**: MySQL has native transactions on a single server,
   no replica set needed. The write-conflict retry (Prisma error P2034) stays — it
   covers MySQL deadlocks too. The Mongo-only `nullIfMalformedId` shortcut (malformed
   ObjectId read as "not found") goes; a bad cuid is just not found, no special case.
5. **Local dev & tests**: no MongoDB/Compass/replica-set setup. A MySQL container
   (`mysql:8` via Docker, already installed) stands in for `mongodb-memory-server`: the
   test harness starts one, runs the migrations into a scratch `kanung_test` database,
   and the existing `clearDatabase` (plain `deleteMany` calls, already provider-agnostic)
   resets it between test files. `SETUP_GUIDE.md` and `.env.example` updated to match
   (`DATABASE_URL=mysql://...`).
6. **CI**: swap the cached MongoDB-binary step for a cached MySQL Docker image pull.
7. **Seed/clear scripts**: already plain Prisma calls with no Mongo-specific code; only
   change is dropping the `ensureIndexes()` call now that file is gone.

## Not in this slice (Later)

- Confirming the real hosting account runs Node and reaches a MySQL database (Task 13's
  first bullet) — no hosting access yet.
- A one-off script to copy today's MongoDB dev data into MySQL — skipped, since the seed
  script recreates sample data either way and there is no real data to lose. Revisit only
  if the owner wants to keep what is in the local database now.
- Upgrading Prisma past 6.19 — it was pinned only because Prisma 7 drops MongoDB
  support; MySQL removes that reason, but the upgrade itself is a separate change.

## Risks

- cuid ids are longer strings than Mongo ObjectIds; nothing in the code assumes a fixed
  id length or format (checked).
- Every schema change now needs an explicit migration (`prisma migrate dev --name ...`)
  instead of `db push`. Slower, but normal for a relational database and expected by
  Task 13.
- Local developers need Docker (already on this machine) or a MySQL install, in place of
  MongoDB Compass.

## Order of work

1. Convert `schema.prisma`; generate the first migration.
2. Remove `prisma/indexes.ts`; simplify `transaction.ts`.
3. Swap the test/e2e database bootstrap to Docker MySQL.
4. Update `SETUP_GUIDE.md`, `.env.example`, the CI workflow.
5. Run the full suite, lint, typecheck and the browser smoke test against MySQL; fix
   whatever breaks.
6. Log and commit — likely several commits, as with other multi-part slices.
