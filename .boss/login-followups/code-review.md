# Code Review: Login Follow-ups

## Summary

- **Verdict: approved**. 0 critical, 0 major, 3 minor. None of the minors blocks QA.
- **Must fix:** none.
- The code matches `.boss/login-followups/architecture.md` (L-1 to L-10). Checks run in the order the design gives: active, then `sv`, then pending password. A pending user can call only `/me` and `/auth/password`, and every other `requireAuth` route returns 403 with the cookie kept. `sessionVersion` and `passwordHash` never reach a response. Change-own counts the attempt before the first await (the M-1 pattern), under its own key. The e2e server can only reach the in-memory `kanung_test` database. `npm test` (repo root): exit 0, 12 files, 219 tests passed.

## Scope

- Base `e3b1c50`, head `c23dcc9` (12 commits, `7324e1e..c23dcc9`). Excluded: `progress-log.md`, `.boss/`.
- 40 files changed (+1404 / -153).
- Read in full (the diff plus the context needed):
  - root: `.github/workflows/ci.yml`, `.gitignore`, `SETUP_GUIDE.md`, `package.json`, `package-lock.json` (the `@playwright/test`, `playwright` and `playwright-core` 1.66.0 entries only), `playwright.config.ts`, `e2e/constants.ts`, `e2e/smoke.spec.ts`
  - backend: `package.json`, `prisma/indexes.ts`, `prisma/schema.prisma`, `prisma/seed.ts`, `src/controllers/auth.controller.ts`, `src/controllers/staff.controller.ts`, `src/lib/app-error.ts`, `src/lib/password-policy.ts`, `src/middleware/auth.ts`, `src/repositories/user.repository.ts`, `src/routes/auth.routes.ts`, `src/routes/staff.routes.ts`, `src/services/access.ts`, `src/services/auth.service.ts`, `src/services/staff.service.ts`, `tests/e2e-server.ts`, `tests/helpers/test-database.ts`, `tests/setup/db-global.ts`
  - backend tests: `tests/auth.db.test.ts` (L-1, L-2, L-5, L-6 blocks), `tests/staff.db.test.ts` (access, R-7, L-3, L-4 blocks), `tests/users.db.test.ts`, `tests/roles.db.test.ts`, `tests/password-policy.test.ts`. The rest of each test file was only skimmed by test name.
  - frontend: `src/App.tsx`, `src/auth/AuthContext.tsx`, `src/auth/RequireAuth.tsx`, `src/auth/menu.ts`, `src/components/AdminLayout.tsx`, `src/lib/api.ts`, `src/pages/AdminPage.tsx`, `src/pages/ChangePasswordPage.tsx`, `src/pages/StaffPage.tsx`
- Not reviewed: nothing in the diff was skipped.

## Findings

### m-1 (minor): a second tab stays on the password page after the change

`kanung-frontend/src/auth/RequireAuth.tsx:36-38`, `kanung-frontend/src/auth/AuthContext.tsx:48-50`

`mustChangePassword` in React state is set only by `login`, `refresh`, `changePassword` and the 403 handler. Scenario: a pending user has two tabs open and changes the password in tab A. Tab B still holds `mustChangePassword: true`. Every route in tab B redirects to `/admin/password`, and nothing clears the flag until a full reload. If they try again, the "current password" they type is wrong now, which is confusing. Security is not affected: the server has cleared the flag, and the cookie works in both tabs.

**Fix:** while `user.mustChangePassword` is true, call `refresh()` on window `focus` in `AuthProvider`. Or give the password page a "Already changed it? Reload" link that calls `refresh()`.

### m-2 (minor): change-own can undo an admin reset that runs at the same moment

`kanung-backend/src/services/auth.service.ts:91-107`, `kanung-backend/src/repositories/user.repository.ts:55-66`

`changePassword` reads the hash, runs `bcrypt.compare` and `bcrypt.hash` (about 400 ms in total), then calls `setPassword`, which updates by `id` only. If an admin's `PUT /staff/:id/password` lands inside that window, the member's write comes last. Their password wins, `mustChangePassword` goes back to `false`, and they get a fresh cookie with the newest `sv`. Architecture Risk 7 says "no old session survives". That is not true here: the session that is changing the password survives the reset. The window is narrow and needs the current password, so this is low risk. It does matter in the one case where a reset is used: an account that may be compromised.

**Fix:** have `requireAuth` keep the session's `sv` (for example in `res.locals.sessionVersion`). Make the change-own write conditional on it: `updateMany({ where: { id, sessionVersion: sv } })`, and return 401 when no row matched. Otherwise correct Risk 7 so that it states this case is accepted.

### m-3 (minor): the e2e files are never type-checked or linted

`playwright.config.ts`, `e2e/constants.ts`, `e2e/smoke.spec.ts`; `package.json:14-15`

The root `typecheck` and `lint` scripts run only inside the workspaces. `kanung-backend/tsconfig.json:14` includes `src`, `prisma` and `tests`, and the frontend covers only `src`. Playwright strips types without checking them, so a type error in the spec or the config shows up only when the test fails in CI.

**Fix:** add a small root `tsconfig.json` with `noEmit` that includes `e2e/**/*.ts` and `playwright.config.ts`, and run `tsc -p .` from the root `typecheck` script.

### Checked, no finding

- **e2e and the real database:** `e2e-server.ts` sets `DATABASE_URL` before any dynamic import that creates the shared client. `seed.ts` and `indexes.ts` call `dotenv` only when they run as the main script, and set variables win over `.env` both in Prisma and in Vite (`VITE_API_URL`). `reuseExistingServer: false` and `--strictPort` stop the test from attaching to the dev servers.
- **Logout:** it is public, but `SameSite=Lax` keeps cross-site POSTs from carrying the cookie. The conditional `endSessions` means a stale copy cannot sign out a newer session.
- **Redirect loop:** none. `RequireAuth` skips `/admin/password`, and the login page sends a pending user on to it.
- **CI:** the `e2e` job is independent of `check`, uploads its report on failure, and caches the browsers and MongoDB keyed on the lockfile.
- **Tests:** every acceptance check from L-1 to L-8 has a backend test, and L-9 is the smoke spec. The frontend has no unit tests (unchanged), so its redirect logic is covered only by the e2e test.

## Status

**STATUS**: DONE
**REASON**: No critical or major findings. Three minor ones (a stale pending flag in another tab, a change-own/admin-reset race, e2e files without a type check) can go to QA as they are or be fixed in a follow-up.
