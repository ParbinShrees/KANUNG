# Code Review: Staff Login, Roles and API Conventions

## Summary

- **Verdict: approved with conditions**. 0 blockers, 1 major, 5 minor.
- **Must fix:** M-1. Sending many login requests in parallel gets around the login rate limit (R-3).
- The rest matches the PRD and architecture. `passwordHash` never leaves the repository (`publicUserSelect`). The cookie flags, enumeration defence, error shape, last-admin guard (Mongo) and 401/403 split are all correct. `npm test` (from the repo root): exit 0, 11 files, 148 tests passed.

## Scope

- Base `f16ae0b`, head `a3c88b8` (7 commits, `6562858..a3c88b8`).
- Paths: `kanung-backend`, `kanung-frontend`. 49 files changed (+2601 / -70).
- Read in full: every changed file under `kanung-backend/src` and `prisma/`, plus `kanung-backend/.env.example` and `kanung-backend/package.json` (+1 line: the `jose` dependency), and the frontend files `lib/api.ts`, `auth/*`, `App.tsx`, `components/AdminLayout.tsx`, `pages/LoginPage.tsx` and `pages/StaffPage.tsx`. Test files were only skimmed: `npm test` was run and `Promise.all` usages were searched. Not reviewed: `pages/NoAccessPage.tsx`, `ComingSoonPage.tsx`, `AdminPage.tsx`, `PosPage.tsx`, `lib/ui.ts`, `main.tsx` (trivial markup and wiring).

## Findings

### M-1 (major): the login rate limit can be bypassed with parallel requests

`kanung-backend/src/services/auth.service.ts:66-76`

The code calls `limiter.check(limitKey)` first. It records the failure with `limiter.fail(limitKey)` only after two awaits (`findUserForLogin` and a cost-12 `bcrypt.compare`, about 200 ms or more). If an attacker sends 500 wrong-password requests for one email from one IP at the same moment, all 500 pass `check()` before the first `fail()` runs. That gives 500 guesses per burst instead of 5 per minute. Fresh bursts can repeat once the count expires. No test covers this case: all limiter tests send requests one after another.

**Fix:** count the attempt synchronously before the first `await`. Two ways:
- Add a pending counter to the limiter (`begin(key)` increments it, `end(key, ok)` turns it into a failure or drops it), and have `check()` count pending attempts plus failures.
- Or call `fail()` right after `check()` and remove that entry on success or `ACCOUNT_DISABLED`.

Add a db test: fire 10 concurrent wrong-password logins and expect at least 5 of them to get `429`.

### m-1 (minor): reactivating an account brings its old sessions back

`kanung-backend/src/services/auth.service.ts:37-43`, `kanung-backend/src/middleware/auth.ts:47-49`

The token holds only `sub` and `exp`, and the only per-request check is `user.active`. Scenario: a staff member is deactivated, which blocks their copied cookie (R-9), and is reactivated within 8 hours. The copied cookie from before the deactivation works again.

**Fix:** reuse the planned `User.tokenVersion` (architecture section 1, Risk 7). Bump it on deactivation, put it in the token, and compare it in `requireAuth`. Otherwise, add this case to A-3 / Q-3 as accepted.

### m-2 (minor): a lost update when two admins edit the same member

`kanung-backend/src/services/staff.service.ts:43-51`

`updateUser(db, id, { role, active })` writes both fields, and the field that was not sent comes from the `target` read earlier. Scenario: admin X sends `{role: MANAGER}` and admin Y sends `{active: false}` for the same CASHIER at the same moment. On MySQL, where row locks serialise the two transactions instead of aborting one, the second write puts back the stale role, so the role change is lost silently. The PRD's "last change wins" is about one field, not about undoing a different field.

**Fix:** `updateUser(db, id, change)`: write only what was sent.

### m-3 (minor): the MySQL behaviour of `lockActiveAdmins` is not marked in the code

`kanung-backend/src/repositories/user.repository.ts:63-66`

Architecture Risk 1 says this must change for Task 13: MySQL affected-rows can leave out rows whose value did not change, for example when `updatedAt` gets the same millisecond. The failure would be a spurious `LAST_ADMIN`, not two admins demoted, because the safe direction holds. The code has no `shortcut:` marker, so the Task 13 port can miss it.

**Fix:** add `// shortcut: relies on affected-rows count; on MySQL (Task 13) use SELECT ... FOR UPDATE or an always-changing column`.

### m-4 (minor): `TRUST_PROXY=true` lets clients set their own IP

`kanung-backend/src/config/env.ts:16-20`, `.env.example:16-18`

With `true`, Express takes the left-most `X-Forwarded-For` value, which the client controls. An attacker can rotate that header to get a fresh `ip|email` limiter key on every request, which defeats R-3 entirely.

**Fix:** accept only `false` or a hop count, or at least say in `.env.example` to use the hop count and never `true`.

### m-5 (minor): editing your own account does not refresh the session user

`kanung-frontend/src/pages/StaffPage.tsx:38-55`

When an ADMIN demotes themselves (R-8, with two admins), `user.areas` in `AuthContext` stays stale. The Staff page and the full menu keep showing. Their next action gets a `403` toast instead of the "You do not have access" page (R-6).

**Fix:** call `refresh()` from `useAuth()` after a successful update when `updated.id === user?.id`.

### Risk note (accepted, no change asked for)

`kanung-backend/src/services/auth.service.ts:73-74`: every login with an unknown email runs a cost-12 bcryptjs hash in pure JavaScript on the main thread. Random emails are never rate limited (A-9), so a few requests per second can slow the whole API, POS included. The PRD keeps an IP-wide cap out of scope. Revisit before going live.

## Status

**STATUS**: DONE_WITH_CONCERNS
**REASON**: One major finding (M-1, parallel requests bypass the login rate limit) must be fixed before QA. The other findings are minor.
