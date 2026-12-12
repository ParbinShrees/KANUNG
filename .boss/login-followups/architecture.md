# Architecture: Login Follow-ups (session version, passwords, POS for MANAGER, Playwright smoke test)

## Summary

> Downstream agents: read this section first.
- **Pattern**: unchanged. Express monolith (routes, controllers, services, repositories) plus React SPA, extending `.boss/staff-login/architecture.md`. No new layer.
- **Session revocation**: `User.sessionVersion Int @default(0)` goes into the JWT as claim `sv`. `requireAuth` already reads the user on every request, so it compares `sv` there for free. Logout, deactivate, reactivate, role change, admin password reset and own password change increment it. Closes Q-3 and code-review m-1.
- **mustChangePassword**: `User.mustChangePassword Boolean @default(false)`, set for admin-created staff, admin resets and the seed admin. Enforced **in `requireAuth`, deny by default** (403 `PASSWORD_CHANGE_REQUIRED`). Only `/api/auth/me` and `/api/auth/password` opt out; logout is public anyway.
- **New dependency**: one, `@playwright/test` (root devDependency). Common passwords use a built-in list (no package). The smoke test runs against an in-memory MongoDB replica set started by `kanung-backend/tests/e2e-server.ts`, on ports 4100 and 5174, so it never touches the owner's database or dev server.
- **Main risk**: logout ends **all** sessions of that user (every device). Accepted, because staff accounts are personal (Risk 1).

---

## 0. Requirements (no PRD for this feature)

There is no `prd.md`. This document works from `progress-log.md`: Next steps item 1b, and the answers Q-1 to Q-6 under "Questions and answers". The owner accepted each "Recommended default (project planner)" on 2026-12-12. Q-1 keeps the 8-hour session and the 8 to 128 character limit unchanged. Q-4 needs no change. Later stages trace to these items:

| # | Requirement (source) | Acceptance check |
| --- | --- | --- |
| L-1 | Every session token carries the user's `sessionVersion`. Every protected request compares it (Q-3) | For an active user, a token whose `sv` differs from the database, or that has no `sv`, gets 401 `UNAUTHENTICATED` and the cookie is cleared. An inactive user still gets 401 `ACCOUNT_DISABLED` |
| L-2 | Logout ends the session server-side, even for copies of the cookie (Q-3) | Cookie A copied before logout gets 401 after logout. Logout with no cookie, a bad cookie or an expired cookie still returns 204 |
| L-3 | Deactivate, reactivate and role change end the person's sessions (Q-3, m-1) | Their old cookie gets 401 after each change, including a cookie from before a deactivate-and-reactivate. A no-op PATCH does not end sessions |
| L-4 | ADMIN "Set new password" for a staff member (Q-2) | The new password works and the old one does not. Their sessions end and `mustChangePassword` becomes true. Using it on your own account gets 403. Non-admins get 403 |
| L-5 | "Change my password" for every signed-in user (Q-6) | A wrong current password gives 400 (field `currentPassword`). A new password equal to the current one gives 400. On success: 200, a new cookie, the caller stays signed in, their other cookies get 401, and `mustChangePassword` becomes false |
| L-6 | `mustChangePassword` at first sign-in (Q-6) | New staff and reset staff have it, and so does the seed admin. While it is set, every protected route except `/me` and `/auth/password` gets 403 `PASSWORD_CHANGE_REQUIRED`. The browser sends the user to `/admin/password` |
| L-7 | Refuse very common passwords (Q-1) | Create, reset and change-own reject `password`, `12345678`, `kanung`, `Kanung@123` and the like with 400 `VALIDATION_ERROR` |
| L-8 | MANAGER can open the POS. Payments stays ADMIN and CASHIER (Q-5) | `areasFor("MANAGER")` contains `pos` and not `payments`. The role test covers each role for both areas |
| L-9 | Playwright smoke test in the repository and in CI, run against the in-memory test database (1b) | `npm run e2e` passes locally and in the CI `e2e` job. It connects only to the in-memory `kanung_test` replica set: `DATABASE_URL` is set in the process before any import of the Prisma client, and set values win over any `.env` file. The owner's database gets no writes during the run |
| L-10 | Existing data and the MySQL move keep working (Next steps item 8) | Users stored without the new fields read as `sessionVersion 0` and `mustChangePassword false` after `ensureIndexes`. Only portable types are used (Int, Boolean) |
| L-11 | Run `/unslop` on the two new password screens (1b) | Change-password page and Staff "Set new password" form reviewed |

## 1. Technology research

| Need | Candidates | Choice and reason |
| --- | --- | --- |
| Revoke sessions | Session table, token denylist, version counter on `User` | **Version counter.** The user row is already read on every request, so the check adds no query. A session table or a denylist adds a model, cleanup and a lookup. The trade-off: it cannot end one device only (Risk 1). |
| Where to enforce `mustChangePassword` | Frontend only, in `requireRole`, in `requireAuth` with an opt-out | **`requireAuth`, opt-out.** A frontend-only check can be skipped with curl. Putting it in `requireRole` would leave any future route that uses only `requireAuth` open. Deny-by-default means new routes are covered without anyone remembering to add the check. |
| Common passwords | `zxcvbn` (about 800 kB of dictionaries), Have I Been Pwned range API (network call at login time), built-in list | **Built-in list** of about 30 entries plus the shop name, in `src/lib/password-policy.ts`. The owner asked for "a few very common passwords", and the brief rules out new dependencies. The check compares the lower-cased password, both as typed and with trailing digits and symbols removed (`Password123!` reduces to `password`). |
| Browser test tool | Cypress, Puppeteer plus Vitest, `@playwright/test` | **`@playwright/test`.** It is already named in the plan (Task 12, item 7). Its `webServer` option starts the API and Vite and waits for them, Puppeteer would need that glue code written by hand. `channel: "chrome"` uses the installed Chrome locally. Cypress is heavier, runs in its own app and is weaker at multiple sessions. |
| Where it lives | `kanung-frontend` devDependency, a new `e2e` workspace, root devDependency | **Root devDependency, tests in `/e2e`.** The test covers both apps, and the root already holds the cross-app tool (`concurrently`). A new workspace adds a `package.json` for one spec file. The server script stays in the backend, because it needs backend dependencies (`mongodb-memory-server`, Prisma, `createApp`). |
| Frontend server for e2e | `vite build` + `vite preview`, `vite` dev server | **Vite dev server** with `VITE_API_URL=http://localhost:4100` on port 5174. A preview server would need a second build, because the API URL is baked into the bundle at build time. CI's existing `npm run build` still checks the production build. |

## 2. Architecture changes

**Token**: `signSession(userId, sessionVersion, secret)` signs `{ sub, sv, exp }`. `verifySession` returns `{ userId, sessionVersion }`. It uses `requiredClaims: ["sub", "exp", "sv"]` and rejects a non-integer `sv` as `UNAUTHENTICATED`. Tokens issued before this change have no `sv`, so every user signs in once after the deploy (Risk 2).

**`requireAuth(config, { allowPendingPasswordChange = false } = {})`** runs these checks in order. The cookie is cleared on every 401 `AppError`, as now. The 403 in step 5 keeps it:
1. Verify the token. Then `findSessionUser(id)` selects `publicUserSelect` plus `sessionVersion`.
2. If there is no user, return 401 `UNAUTHENTICATED`.
3. If `!user.active`, return 401 `ACCOUNT_DISABLED`. This runs **before** the `sv` check. Deactivating now also increments `sv`, and checking in this order keeps the staff-login contract: an open session of a deactivated user still gets `ACCOUNT_DISABLED` (PRD R-9; `staff.db.test.ts` deactivation tests unchanged).
4. If `user.sessionVersion !== sv`, return 401 `UNAUTHENTICATED`.
5. If `user.mustChangePassword && !allowPendingPasswordChange`, return 403 `PASSWORD_CHANGE_REQUIRED`. The cookie is **not** cleared here, because the session is valid.

**Logout** stays public and idempotent. The controller always clears the cookie, then calls `auth.service.logout(token, secret)`. That function returns quietly when the cookie is missing, invalid or expired. Otherwise it calls `endSessions(userId, sv)`, which runs `updateMany({ where: { id, sessionVersion: sv }, data: { sessionVersion: { increment: 1 } } })`. The condition means a stale copy cannot sign out a newer session, and the call is safe on MySQL. A database error returns 500, with the cookie still cleared.

**Staff changes** (`staff.service`): `updateStaff` adds `sessionVersion: { increment: 1 }` to the `updateUser` data whenever something actually changes. `setStaffPassword(actorId, id, password)` refuses `id === actorId` (403 `FORBIDDEN`, "Use Change my password for your own account": a walk-up admin session must not skip the current-password check). Otherwise it returns 404 for an unknown id, then calls `setPassword(id, hash, { mustChangePassword: true })`, which also increments `sessionVersion`. `setPassword` returns `{ user: PublicUser, sessionVersion: number }`. `setStaffPassword` returns `user` (the `Staff` response), and change-own uses `sessionVersion` for the new token. `createStaff` sets `mustChangePassword: true`. Changing your own role through PATCH ends your own session, so the Staff page's existing `refresh()` then shows the login page. This is accepted and documented.

**Change own password** (`auth.service.changePassword({ user, currentPassword, newPassword, ip }, { jwtSecret, limiter })`):
1. Check the shared login limiter with key `password|${user.id}`. Run `fail` before the first await (the M-1 pattern).
2. `findUserForLogin(user.email)` reuses the one query that selects `passwordHash`. A wrong current password returns 400 `VALIDATION_ERROR` with `[{ field: "currentPassword", reason: "Current password is incorrect" }]`. It is a 400, not a 401, so `apiFetch` does not treat it as a lost session.
3. If `newPassword` compares equal to the current hash, return 400 with field `newPassword`.
4. `setPassword(id, hash, { mustChangePassword: false })` returns `{ user, sessionVersion }`. Reset the limiter, sign a new token, and the controller sets the cookie and returns `SessionUser`.

**Password policy** (`src/lib/password-policy.ts`): `isCommonPassword(pw)` and `newPasswordSchema = z.string().min(8).max(128).refine(!isCommonPassword, "This password is too common. Choose another.")`. It is used by staff create, staff reset and change-own. Login keeps `min(1)`, so existing passwords still sign in. The seed is not checked: the seed admin must change its password anyway.

**Access**: `pos: ["ADMIN", "MANAGER", "CASHIER"]`. The menu follows automatically through `areas`.

**Frontend**:
- `SessionUser` and `Staff` get `mustChangePassword`.
- `RequireAuth` redirects a signed-in user who has `mustChangePassword` to `/admin/password`, unless they are already on it.
- `AuthContext` gets `changePassword(current, next)`, which posts and stores the returned user.
- New `pages/ChangePasswordPage.tsx` (route `/admin/password` inside `AdminLayout`). Fields: current, new, confirm (the confirm match is checked in the browser only). Field errors come from `details`. On success it navigates to `/admin` with a notice.
- `AdminLayout` header gets a "Change password" link next to Logout.
- `StaffPage` gets a "Set new password" button on every row except your own. It opens an inline password field with Save and Cancel. The status column shows "Must change password".

## 3. Files (new or changed)

```
kanung-backend/prisma/schema.prisma        User + sessionVersion Int @default(0), mustChangePassword Boolean @default(false)
kanung-backend/prisma/indexes.ts           + backfills {sessionVersion:{$exists:false}} -> 0, {mustChangePassword:{$exists:false}} -> false
kanung-backend/prisma/seed.ts              seed admin mustChangePassword: true
kanung-backend/src/lib/app-error.ts        + "PASSWORD_CHANGE_REQUIRED"
kanung-backend/src/lib/password-policy.ts  new: COMMON_PASSWORDS, isCommonPassword, newPasswordSchema
kanung-backend/src/services/access.ts      pos + MANAGER
kanung-backend/src/services/auth.service.ts  sv in token, toSessionUser + mustChangePassword, logout, changePassword
kanung-backend/src/services/staff.service.ts createStaff flag, updateStaff increment, setStaffPassword
kanung-backend/src/repositories/user.repository.ts  publicUserSelect + mustChangePassword; findSessionUser + sessionVersion;
                                           endSessions, setPassword; updateUser data accepts the increment
kanung-backend/src/middleware/auth.ts      sv compare, allowPendingPasswordChange option
kanung-backend/src/controllers/{auth,staff}.controller.ts, routes/{auth,staff}.routes.ts
kanung-backend/tests/setup/test-database.ts new: startTestDatabase() taken out of db-global.ts (replica set, db push, kanung_test guard, ensureIndexes)
kanung-backend/tests/setup/db-global.ts    calls startTestDatabase(); provides the URL and stops the replica set as before
kanung-backend/tests/e2e-server.ts         new: in-memory DB, seedDatabase, createApp on 4100
kanung-backend/package.json                + "e2e:server": "tsx tests/e2e-server.ts"
kanung-frontend/src/auth/{menu.ts,AuthContext.tsx,RequireAuth.tsx}, components/AdminLayout.tsx,
kanung-frontend/src/pages/{ChangePasswordPage.tsx (new),StaffPage.tsx}, App.tsx
playwright.config.ts, e2e/constants.ts, e2e/smoke.spec.ts   new (root)
package.json                               + devDependency @playwright/test, "e2e": "playwright test"
.gitignore                                 + test-results/, playwright-report/
.github/workflows/ci.yml                   + job e2e
```

## 4. Data model

| Field | Type | Notes |
| --- | --- | --- |
| `User.sessionVersion` | `Int @default(0)` | Only increased with `{ increment: 1 }`, which is atomic on Mongo and MySQL. Never sent to the browser. |
| `User.mustChangePassword` | `Boolean @default(false)` | Sent in `SessionUser` and `Staff`. |

Backfill: Prisma fails when it reads a document that lacks a required field, so `ensureIndexes` sets both fields, the same way it set `active`. Run `npm run db:push` once after pulling. Existing users get `false`, so the owner's current admin is not forced to change its password. A fresh `npm run seed` does force it.

## 5. API design (changes only; conventions, error shape and existing codes unchanged)

| Method | Path | Description | Auth | Request | Success | Errors |
| --- | --- | --- | --- | --- | --- | --- |
| POST | `/api/auth/login` | Unchanged flow | No | unchanged | `200 SessionUser` + cookie with `sv` | unchanged |
| POST | `/api/auth/logout` | Clear cookie and end all of this user's sessions | No | none (reads the cookie) | `204` | `500` (DB down; cookie still cleared) |
| GET | `/api/auth/me` | Current user, allowed while a password change is pending | Cookie (pending allowed) | none | `200 SessionUser` | `401` |
| POST | `/api/auth/password` | Change my password | Cookie (pending allowed) | body `{ currentPassword: string(1..128), newPassword: NewPassword }` | `200 SessionUser` + new cookie | `400 VALIDATION_ERROR` (fields `currentPassword`, `newPassword`) `401` `429 RATE_LIMITED` |
| POST | `/api/staff` | Add staff; created with `mustChangePassword: true` | Cookie+ADMIN | `password: NewPassword`, the rest unchanged | `201 Staff` | as before, `403 PASSWORD_CHANGE_REQUIRED` |
| PATCH | `/api/staff/:id` | As before; a real change ends the target's sessions | Cookie+ADMIN | unchanged | `200 Staff` | as before, `403 PASSWORD_CHANGE_REQUIRED` |
| PUT | `/api/staff/:id/password` | Set new password for another staff member | Cookie+ADMIN | params `{ id: string(min 1) }`; body `{ password: NewPassword }` | `200 Staff` (`mustChangePassword: true`) | `400` `401` `403 FORBIDDEN` (own id, non-admin) `403 PASSWORD_CHANGE_REQUIRED` `404` |

- `NewPassword` = `string(8..128)`, not trimmed, not in the common list.
- `SessionUser = { id, name, email, role, areas: string[], mustChangePassword: boolean }`.
- `Staff = { id, name, email, role, active, mustChangePassword: boolean, createdAt }`.
- Every route behind `requireAuth`, apart from `/me` and `/auth/password`, can now return 403 `PASSWORD_CHANGE_REQUIRED`.

New error code: `PASSWORD_CHANGE_REQUIRED`, HTTP 403. Meaning: the session is valid, but the user must change their password first. The cookie is kept.

## 6. Security

- A copied cookie dies on logout, on any account change and on any password change. The 8-hour expiry stays as the upper bound.
- Setting someone else's password needs ADMIN. Your own password always needs the current one, and wrong guesses go through the login limiter (5 failures per minute) under their own key, `password|<userId>`.
- Password responses never echo a password. `sessionVersion` and `passwordHash` never leave the server: `findSessionUser` uses its own select, and `publicUserSelect` does not include `sessionVersion`.
- e2e safety: `e2e-server.ts` never imports `dotenv` or `config/env.ts`. It sets `DATABASE_URL` to the replica-set URI (database `kanung_test`, the existing guard) **before** a dynamic `import()` of `seed.ts`, `app.ts` and `health.repository.ts`, so the shared Prisma client can only connect to the throwaway database.

## 7. Infrastructure: Playwright

- **`tests/e2e-server.ts`**:
  1. `startTestDatabase()`, which is shared with `db-global.ts`.
  2. Set `process.env.DATABASE_URL`, then dynamically import the seed, the app and `pingDatabase` (`repositories/health.repository.ts`). All three load the shared Prisma client, so none of them may be imported statically.
  3. `seedDatabase(prisma, parseSeedEnv(process.env))`. The seed admin email and password come from the env that Playwright passes. The seed products are reused later by Next steps item 7.
  4. `createApp({ clientUrl: "http://localhost:5174", jwtSecret: <fixed test secret>, pingDatabase })`, then `.listen(4100)`.
  5. On SIGINT or SIGTERM, close the server and call `replSet.stop()`.
- **`playwright.config.ts`**:
  - `testDir: "e2e"`, `workers: 1`, `retries: 0` (the spec changes passwords on a server seeded once, so a retry would fail at its first sign-in and only hide the real failure), `trace: "retain-on-failure"`, `use.baseURL: "http://localhost:5174"`.
  - Browser: `channel: process.env.CI ? undefined : "chrome"`. Locally it uses the installed Chrome. CI uses Playwright's Chromium.
  - `webServer` starts two servers, both with `reuseExistingServer: false`, so they never attach to the owner's running dev servers:
    - the API: `npm run e2e:server -w kanung-backend`, env `SEED_ADMIN_*` from `e2e/constants.ts`, url `http://localhost:4100/api/health`, `timeout: 300_000` (first MongoDB download);
    - Vite: `npm run dev -w kanung-frontend -- --port 5174 --strictPort`, env `VITE_API_URL=http://localhost:4100`, url `http://localhost:5174`.
- **CI**: a new job `e2e` runs in parallel with `check`. Steps:
  1. checkout, setup-node 24 with the npm cache, and the same MongoDB cache step;
  2. cache `~/.cache/ms-playwright`, keyed by `package-lock.json`;
  3. `npm ci`;
  4. `npx playwright install --with-deps chromium`;
  5. `npm run e2e`;
  6. on failure, upload `playwright-report/` and `test-results/` with `actions/upload-artifact`, pinned to the current major the way the other actions are.
  - If `npm ci` flags `@playwright/test` or `playwright` under `allowScripts`, set it to `false` there. Browsers come from the explicit install step.

## 8. Technical risks

| # | Risk | Trigger | Response |
| --- | --- | --- | --- |
| 1 | Logout on one device signs the same user out everywhere | One account used on two tills | Accepted: accounts are personal (the log calls it "sign out everywhere"). Per-device logout would need a session table. Revisit only if the owner asks. |
| 2 | Every existing cookie stops working at deploy | Tokens without `sv` | Intended: one extra sign-in. Nothing is lost. |
| 3 | Seed admin must change its password after every local `npm run seed`, and `.env`'s `SEED_ADMIN_PASSWORD` then only works for that first sign-in | Developer reseeds | Accepted. It enforces the go-live checklist item ("change seed admin password") automatically, because production gets its admin from the seed too. Note it in `SETUP_GUIDE.md`. |
| 4 | Changing your own role signs you out | Admin edits their own row | Accepted and documented. The Staff page already refreshes, then shows the login page. |
| 5 | e2e ports already in use | Something else listens on 4100 or 5174 | `--strictPort` and `reuseExistingServer: false` fail fast with a clear message. They never use the wrong server. |
| 6 | Orphan `mongod` after an aborted e2e run on Windows | Ctrl+C or a crash | The signal handlers stop the replica set, and Playwright kills the process tree. Any leftover data is temporary only and never the owner's database. |
| 7 | Admin reset and own change at the same moment | Race | Last write wins. Both increment `sessionVersion`, so no old session survives. Accepted. |
| 8 | A future route forgets `requireAuth` | New feature | Unchanged from staff login: every route uses `requireAuth` + `requireRole`, and the reviewer checks it. |

## 9. Implementation tasks (in order; test first; one commit each)

1. **Data model and backfill.** Schema fields, `ensureIndexes` backfills, `publicUserSelect` + `mustChangePassword`, `findSessionUser` + `sessionVersion`, `endSessions`, `setPassword`. Stop the dev server before `prisma generate`. Tests (`users.db.test.ts`): a user inserted without the fields reads as `0` / `false` after `ensureIndexes`; `publicUserSelect` never returns `sessionVersion` or `passwordHash`; `endSessions` with a stale version changes nothing.
2. **Session version in token and `requireAuth`; logout.** Tests (`auth.db.test.ts`): a token with an old `sv` gets 401 and the cookie is cleared; a token without `sv` (signed by hand with `jose`) gets 401; logout makes a copied cookie get 401 (L-2); logout without a cookie, with a garbage cookie or with an expired cookie gives 204 and writes nothing; a stale cookie's logout does not end the current session; login and `/me` return `mustChangePassword`.
3. **Staff changes end sessions (L-3).** Tests (`staff.db.test.ts`): role change, deactivate and reactivate each make the old cookie get 401 (after a deactivate the code is still `ACCOUNT_DISABLED`, because the active check runs before the `sv` check); the deactivate-then-reactivate copy gets 401 (m-1); a no-op PATCH keeps the session; the concurrent last-admin test still passes.
4. **Password policy (L-7).** Tests (`password-policy.test.ts`, unit): list entries, the shop name, case and trailing-digit or symbol variants are refused; ordinary 8+ character passwords pass; staff create returns 400 for `Kanung@123`.
5. **mustChangePassword enforcement (L-6).** `createStaff` sets the flag, the seed sets it for the admin, plus the `requireAuth` option and the new error code. Tests: a pending user gets 403 `PASSWORD_CHANGE_REQUIRED` on `/api/staff` with the cookie kept, but 200 on `/me`; the seed admin has the flag (`seed.test` or `auth.db`); a staff member created through the API has it.
6. **Admin "Set new password" (L-4).** Route, controller, service. Tests: the new password signs in and the old one does not; the target's old cookie gets 401; the flag is set; own id gives 403; MANAGER gives 403; unknown id gives 404; a common password gives 400.
7. **Change my password (L-5).** Tests: a wrong current password gives 400 with field `currentPassword` and no `Set-Cookie`; the same password gives 400; success gives 200 with a new cookie that works, the previous cookie and a second device's cookie get 401, and the flag is cleared; the sixth wrong attempt within a minute gives 429.
8. **MANAGER on POS (L-8).** `access.ts`. Tests (`roles.db.test.ts`): update the `pos` expectations (MANAGER allowed) and keep `payments` refusing MANAGER; check the `areasFor` output for each role.
9. **Frontend.** `menu.ts` types, `AuthContext.changePassword`, `RequireAuth` redirect, `ChangePasswordPage`, `AdminLayout` link, the Staff page reset form and "Must change password" status. Then run `/unslop` on both password screens (L-11). Check: typecheck, lint, run the app (`npm run dev`) and click through L-4 to L-6 as ADMIN, CASHIER and MANAGER (MANAGER sees POS and not Payments).
10. **Playwright smoke test and CI (L-9).** Take `startTestDatabase()` out of `db-global.ts` (the db tests must still pass), then add `e2e-server.ts`, `playwright.config.ts`, the constants and the spec, the root script and devDependency, `.gitignore` and the CI job. Spec `e2e/smoke.spec.ts`:
    1. Sign in as the seed admin. The browser lands on `/admin/password`. Trying `password123` shows the "too common" error. Change the password, which lands on `/admin`.
    2. Open Staff from the menu and see the table. Add a CASHIER. The row shows "Must change password".
    3. Sign out.
    4. Sign in as the cashier. The browser lands on `/admin/password`. Change the password.
    5. The menu shows exactly POS and Payments. `/admin/staff` shows the no-access page.
    6. Sign out. Going to `/admin` redirects to the login page.

    Check: `npm run e2e` passes locally (Chrome channel), and the CI `e2e` job passes.
11. **Docs.** Note Risk 3 in `SETUP_GUIDE.md` (the seed admin must change its password; run `db:push` after pulling) and add `npm run e2e` to the README or setup guide. Log entry, then commit and push.

## 状态

**STATUS**: DONE
**REASON**: Architecture for login follow-ups written from 1b and Q-1 to Q-6 (no PRD), with L-1 to L-11 traced to design sections and an ordered task list with tests.
