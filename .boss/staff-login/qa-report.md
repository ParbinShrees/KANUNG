---
type: qa-report
outputFor: [devops, boss]
dependencies: [tasks]
---

# QA Report: Staff Login, Roles and API Conventions

## Summary

> Boss: read this section first to judge the quality gate.

- **Overall**: ⚠️ Conditional release. The feature works in a real browser: 72 walk-through checks, 0 product defects. **Gate 1 is not met on one item**: there is no committed E2E suite. The owner is asked in the progress log whether to accept this (see Gate 1).
- **Coverage (backend)**: statements 96.09%, branches 88.81%, functions 96.84%, lines 97.17% (`npm run test:coverage -w kanung-backend`, exit code 0). The frontend has no tests, which architecture Risk 5 accepts.
- **Pass / fail**: automated 152 passed / 0 failed / 0 skipped. Browser walk-through: 72 checks, 70 passed on the first run. The 2 failures were timing errors in the QA script. A rerun confirmed both behaviours work (see 3.3).
- **P0/P1 bugs**: none. The only bug, BUG-001 (P3, cosmetic), is now fixed and verified.
- **E2E status**: a manual Playwright walk-through passed. No E2E test is committed to the repo. That is the project's planned Next steps item 7.

## Report information

- Feature: staff-login. The automated results apply to commit `27adc29` (coverage setup and the BUG-001 fix, on top of `0d60242`, which has the M-1 fix). `npm test` and `npm run test:coverage -w kanung-backend` were re-run on `27adc29`: both exit code 0, 152/0/0, the same coverage figures. The browser walk-through ran on `0d60242`. The BUG-001 focus re-check ran on the code that is now committed as `27adc29`.
- Date: 2026-12-12. Tester: QA Agent.
- Environment: Windows 11, Node 24.18, Chrome (stable) driven by playwright-core 1.66, headless. Isolated stack: `MongoMemoryReplSet` with database `kanung_qa`, API from `createApp` on :4100, Vite on :5174 with `VITE_API_URL=http://localhost:4100`. Seed: one user per role plus one deactivated user. The owner's database on :27017 and the dev servers on :4000/:5173 were not touched. Everything QA started was stopped at the end.

## 0. Evidence Summary

| Evidence | Status | Evidence |
| --- | --- | --- |
| Core user paths | Pass | `scratchpad/qa/walk.mjs`, `walk.log`, screenshots below |
| Real payload | Pass | The UI submitted to the real API and the real in-memory Mongo. No mocks |
| Schema validation | Pass | The server zod message "Too small: expected string to have >=8 characters" showed by the password field; EMAIL_TAKEN showed by the email field |
| Contract Matrix | Not verified | There is no `tasks.md` Contract Matrix for this feature. The backend db tests cover the API contracts |
| Red to green | Pass | M-1: `auth.db.test.ts:215` concurrent burst test, added in `0d60242`, passes |
| Permission attacks | Pass | Signed out, every role versus forbidden pages, CASHIER `GET /api/staff` gives 403 FORBIDDEN, a deactivated session is refused |
| Pagination / empty / old data | Not applicable | The staff list has no pagination. An empty list cannot happen because the seed admin always exists |

## 0.1 Core user path replay (browser, `node walk.mjs`, exit code 0)

| Path | Result | Notes |
| --- | --- | --- |
| Signed out: `/admin`, `/admin/staff`, `/admin/pos` redirect to `/admin/login` | Pass | |
| Empty fields | Pass | "Enter your email." and "Enter your password." appear; 0 requests to `/api/auth/login` |
| Wrong password | Pass | "Email or password is incorrect"; password cleared, email kept |
| Deactivated account | Pass | "This account is disabled. Please ask an administrator." |
| 6 wrong attempts | Pass | "You can try again in 57 seconds", the button is disabled, the countdown goes 57 to 55 |
| Return to requested page | Pass | `/admin/staff`, then login, lands on `/admin/staff` |
| Menus per role (R-6) | Pass | ADMIN all 8 entries; MANAGER Stock, Products, Orders, Reports; CASHIER POS, Payments; STAFF Stock |
| Forbidden pages | Pass | 17 role/URL pairs show "You do not have access" |
| Signed-in user opens `/admin/login` | Pass | Goes to `/admin`, all 4 roles |
| Logout | Pass | Goes to `/admin/login`; Back shows no protected content; `/admin` is protected again, all 4 roles |
| Staff list | Pass | 5 rows with role, status and date; no hash |
| Add staff | Pass | New ADMIN "Bina Backup" appears as Active and can sign in |
| EMAIL_TAKEN with different case | Pass | `ADMIN@QA.TEST` gives "A staff member with this email already exists." by the email field |
| Change role | Pass | MANAGER to STAFF saved and still there after reload |
| Deactivate (confirm dialog accepted) | Pass | Row shows Deactivated, button changes to Activate |
| Open session of the deactivated user | Pass | Their next action (a role change) goes to login with "Please sign in again."; the change was not applied; signing in again is refused |
| LAST_ADMIN | Pass | Demote and deactivate the only admin: "At least one active administrator is required"; the select goes back to Admin and the account stays Active |
| Reactivate | Pass | |
| Keyboard focus | Pass | Tab through email, password, Sign in: each shows a ring (box-shadow) |
| 375 px width | Pass | `scrollWidth` = 375, no horizontal scroll |

## 0.3 QA attack checks

| Attack | Scenario | Expected | Actual | Status |
| --- | --- | --- | --- | --- |
| Privilege escalation | CASHIER calls `GET /api/staff` from the page | 403 | `[403, "FORBIDDEN"]` | Pass |
| Stale session | Deactivated ADMIN acts from an open page | 401, signed out | Login page with "Please sign in again."; no write | Pass |
| XSS | Staff name `<img src=x onerror=window.__x=1>` | Shown as text | Shown as text; `window.__x` undefined | Pass |
| Brute force | 6 wrong attempts | 429 with a countdown | Countdown shown, button disabled | Pass |
| Second page / old data | n/a | | | Not applicable |

## 3. Automated results (run from the repo root)

| Scope | Command | Exit code | Pass / fail / skip | Failure details |
| --- | --- | --- | --- | --- |
| Typecheck | `npm run typecheck` | 0 | n/a (no errors) | none |
| Lint | `npm run lint` | 0 | n/a (no errors) | none |
| Tests | `npm test` | 0 | 152 / 0 / 0 (11 backend files) | none. Frontend: `echo "No frontend tests yet"` |
| Build | `npm run build` | 0 | n/a | none |
| Backend coverage | `npm run test:coverage -w kanung-backend` | 0 | 152 / 0 / 0 (11 files) | none |
| Browser walk-through | `node walk.mjs` in the scratchpad `qa` folder | 0 | 70 / 2 / 0 of 72 | 2 script timing errors, see 3.3 |
| BUG-001 re-check | `node focus.mjs` in the scratchpad `qa` folder (owner's dev server :5173, read-only) | 0 | 2 / 0 / 0 | none |

**Test mix.** By file: 5 unit, 6 integration (`*.db.test.ts`), 0 E2E. By test: 38 unit (25%), 114 integration (75%), 0 E2E, out of 152. The counts come from `npx vitest run --reporter=json` in `kanung-backend` (exit code 0). The 6 integration files are `auth`, `database`, `roles`, `staff`, `stock` and `users`. They run against an in-memory replica set; only the Mongo server itself is replaced, and nothing else is mocked.

Why this differs from 70/20/10: most of this feature is login, session and database rules (the last-admin guard, deactivation, unique email, role checks on each request). Those only mean something against a real database, and the in-memory replica set keeps the tests fast. E2E is the open item (Gate 1).

### 3.2 Coverage

| Metric | Measured | Target | Met |
| --- | --- | --- | --- |
| Statements (backend `src/`, `server.ts` excluded) | 96.09% (320/333) | 70% | Yes |
| Branches | 88.81% (143/161) | 70% | Yes |
| Functions | 96.84% (92/95) | 70% | Yes |
| Lines | 97.17% (275/283) | 70% | Yes |
| Frontend | no tests (accepted in architecture Risk 5) | n/a | n/a |

Measured with `@vitest/coverage-v8` 5.1.2 through `npm run test:coverage -w kanung-backend` (exit code 0). The log is `scratchpad/qa/coverage.log`.

### 3.3 The two script failures

- "newly added staff can sign in" and "deactivate via confirm -> Deactivated" failed in `walk.mjs` because of how the script waited. The later steps in the same run depend on both: Bina Backup opened the ADMIN-only Staff page, was then signed out as deactivated, and the Activate button existed. A focused rerun (`node debug.mjs`) showed the header "Bina Backup Admin Sign out" right after login, and a row going Active, then dialog, then Deactivated. Not product defects.

## 4. Bugs

| Severity | Count |
| --- | --- |
| P0 | 0 |
| P1 | 0 |
| P2 | 0 |
| P3 | 1 (fixed) |

**BUG-001 (P3, cosmetic): FIXED and verified.** Inputs now use `focus:ring-1 focus:ring-stone-900` (`ui.ts:8`, `StaffPage.tsx:121`). The re-check on the owner's dev server (read-only: Tab through the empty form, nothing submitted) measured a dark border plus a 1px dark ring (`oklch(0.216 …) 0 0 0 1px`) on both email and password. Screenshot: `C:\Users\NABRAJ\AppData\Local\Temp\claude\s\607035915571\scratchpad\qa\12-focus-fixed.png`. The original finding follows.

Original finding: the input focus ring is faint for its first frame. `kanung-frontend/src/lib/ui.ts:7` `inputClass` uses `focus:ring-stone-900/20` with `transition-colors`. In the Tab screenshot (`10-focus-tab1.png`), taken right after the key press, the email border is still mid-transition and looks light grey. The button ring (`10-focus-tab3.png`) is clearly visible. Expected: an obvious focus state on inputs. Actual: visible, but low contrast for a moment. Possible fix: a solid `focus-visible:ring-stone-900` on inputs, the same as buttons. Optional.

## 7. Compatibility

| Browser / device | Status | Method |
| --- | --- | --- |
| Chrome stable, desktop 1280x800 | Pass | playwright-core, headless |
| Chrome stable, mobile 375x740 (login page only) | Pass | playwright-core viewport |
| Firefox, Safari, Edge | Not tested | |

## Gate 1

- [x] Unit tests all pass: `npm test` exit code 0, 152/0/0.
- [x] Coverage ≥ 70%: backend lines 97.17%, statements 96.09%, branches 88.81%, functions 96.84% (`npm run test:coverage -w kanung-backend`, exit code 0). The frontend has no tests, which architecture Risk 5 accepts.
- [x] No P0/P1 bugs: 0 P0, 0 P1. The one P3 (BUG-001) is fixed and verified.
- [ ] E2E tests written and passing: the manual Playwright walk-through passed (72 checks), but no E2E spec is committed, so CI cannot repeat it. The committed Playwright smoke test is the project's planned Next steps item 7. The owner is asked in the progress log whether to accept that for this feature.
- [x] Integration tests pass: 6 `*.db.test.ts` files against a real in-memory Mongo, within the 152 passing tests.

**Verdict: ⚠️ Conditional release (有条件发布). Gate 1 is 4 of 5.** The only unmet item is the committed E2E suite. It becomes a pass only if the owner waives it for this feature (Next steps item 7); otherwise the gate stays unmet.

## Screenshots

- `C:\Users\NABRAJ\AppData\Local\Temp\claude\s\607035915571\scratchpad\qa\01-login.png`
- `C:\Users\NABRAJ\AppData\Local\Temp\claude\s\607035915571\scratchpad\qa\02-wrong-password.png`
- `C:\Users\NABRAJ\AppData\Local\Temp\claude\s\607035915571\scratchpad\qa\03-rate-limited.png`
- `C:\Users\NABRAJ\AppData\Local\Temp\claude\s\607035915571\scratchpad\qa\04-admin-menu.png`
- `C:\Users\NABRAJ\AppData\Local\Temp\claude\s\607035915571\scratchpad\qa\05-cashier-menu.png`
- `C:\Users\NABRAJ\AppData\Local\Temp\claude\s\607035915571\scratchpad\qa\06-no-access.png`
- `C:\Users\NABRAJ\AppData\Local\Temp\claude\s\607035915571\scratchpad\qa\07-staff-page.png`
- `C:\Users\NABRAJ\AppData\Local\Temp\claude\s\607035915571\scratchpad\qa\08-session-ended.png`
- `C:\Users\NABRAJ\AppData\Local\Temp\claude\s\607035915571\scratchpad\qa\09-last-admin.png`
- `C:\Users\NABRAJ\AppData\Local\Temp\claude\s\607035915571\scratchpad\qa\10-focus-tab1.png`, `10-focus-tab2.png`, `10-focus-tab3.png` (same folder)
- `C:\Users\NABRAJ\AppData\Local\Temp\claude\s\607035915571\scratchpad\qa\11-login-375.png`
- `C:\Users\NABRAJ\AppData\Local\Temp\claude\s\607035915571\scratchpad\qa\12-focus-fixed.png` (BUG-001 re-check)

## Not covered

- Server unreachable ("Cannot reach the server"), the loading state, and an expired 8-hour session in the browser. The code paths exist (`RequireAuth.tsx`); the backend db tests cover SESSION_EXPIRED.
- Two tabs where one logs out; an ADMIN demoting themselves while two admins exist (m-5 fix) in the browser.
- The Staff page at 375 px.

## Status

**STATUS**: REVISION_NEEDED
**REASON**: Coverage is met and BUG-001 is fixed. The one remaining Gate 1 item is the committed E2E suite (Next steps item 7), waiting for the owner's waiver.
