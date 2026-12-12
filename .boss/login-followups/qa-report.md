---
type: qa-report
outputFor: [devops, boss]
dependencies: [code-review]
---

# QA Report: Login Follow-ups

## Summary

> Boss: read this section first to judge the quality gate.

- **Overall**: ✅ Pass. Gate 0 is green, and Gate 1 is 5 of 5. The browser walk-through found no P0, P1 or P2 bugs. There are 2 new P3 findings (keyboard focus and a 375 px overflow), both optional.
- **Coverage (backend)**: statements 96.69%, branches 91.37%, functions 97.22%, lines 97.6%.
- **Pass / fail**: automated: 221 / 0 / 0, plus the e2e smoke test 1 / 0 / 0. Browser walk-through: 49 checks, 46 passed. The 3 that failed were script or tool limits, and the re-checks in section 2.1 explain them.
- **Review follow-ups**: m-1 (`720c646`) verified in the browser, with a dispatched focus event (see 2.1). m-2 (`173044a`) is covered by the backend suite (221 tests). m-3 was accepted, so it was not tested.

## Report information

- Commit `173044a`. Date 2026-12-12. Tester: QA Agent.
- Environment: Windows 11, Node 24.18, Chrome stable driven by `playwright` 1.66 from the repo's `node_modules` (headless; one headed re-check).
- Isolated stack: `npm run e2e:server -w kanung-backend` (in-memory replica set on :4100) with test-only `SEED_ADMIN_*` values, and Vite on :5174 with `VITE_API_URL=http://localhost:4100`. The owner's database (:27017) and the dev app (:4000/:5173) were not touched. Every process QA started was killed by its PID tree, and afterwards :4100 and :5174 were confirmed free.
- Scripts and logs are in `C:\Users\NABRAJ\AppData\Local\Temp\claude\s\607035915571\scratchpad\qa\`: `lf-walk.mjs`/`lf-walk.log`, `lf-debug.mjs`, `lf-375.mjs`, and the `g0-*.log` files.

## 1. Gate 0 (run from the repo root)

| Scope | Command | Exit code | Pass / fail / skip | Failure details |
| --- | --- | --- | --- | --- |
| Typecheck | `npm run typecheck` | 0 | n/a | none |
| Lint | `npm run lint` | 0 | n/a | none |
| Tests | `npm test` | 0 | 221 / 0 / 0 (12 files) | none |
| Backend coverage | `npm run test:coverage -w kanung-backend` | 0 | 221 / 0 / 0 | none. Statements 96.69% (380/393), branches 91.37% (180/197), functions 97.22% (105/108), lines 97.6% (326/334) |
| Frontend build | `npm run build -w kanung-frontend` | 0 | n/a | none |
| E2E | `npm run e2e` | 0 | 1 / 0 / 0 (`smoke.spec.ts`, 29.8 s) | none |

## 2. Exploratory browser checks (`node lf-walk.mjs`, exit code 1: 46 / 3 / 0)

| Area | Result | Notes |
| --- | --- | --- |
| L-8 MANAGER menu | Pass | Stock, Products, Orders, Reports, POS. No Payments. `/admin/pos` opens. `/admin/payments` shows "You do not have access" |
| L-6 forced change | Pass | Seed admin, new MANAGER, and a reset CASHIER are all sent to `/admin/password`. A pending user who goes to `/admin/pos` stays on the password page |
| L-4 own row | Pass | The "(you)" row has no "Set new password". The other 2 rows have it |
| L-4 reset form | Pass | Input gets autofocus. Empty: "Enter a new password." `password`: "too common". `short`: the zod min-length message. Cancel closes the form. Save: "New password set for Ravi Cashier." The row shows "Must change password" |
| L-4 old session ended | Pass (re-checked) | Member's old password is refused, the reset password works and forces a change. The old tab goes to login on its next API call or reload (2.1-A) |
| L-5 page errors | Pass | Wrong current password: "Current password is incorrect" (still signed in). `Kanung@123`: "too common". Mismatch: "The passwords do not match." Same as current: "Choose a password different from the current one". Valid: `/admin` with "Your password was changed." |
| m-1 two tabs | Pass (synthetic focus) | Tab B is held on `/admin/password`. Tab A changes the password. After a `focus` event, tab B's pending notice is gone and its POS link opens `/admin/pos` |
| L-2 logout across contexts | Pass (re-checked) | Sign out in context 2. Context 1 then lands on login, and its cookie gets 401 on `/api/auth/me` |
| Keyboard focus | Pass, see BUG-001 | Header "Change password", "Set new password", Save and Cancel show a 2px ring with an offset. The reset input and "Current password" show a 1px dark ring |
| 375 px | Change page passes, see BUG-002 | Change password page `scrollWidth` 375 |

### 2.1 The 3 failed checks (`node lf-debug.mjs`, exit code 0)

- **A. "cashier old session -> login"**: the walk clicked POS, which is a client-side route. The POS page is a placeholder that makes no API call (requests seen: `/api/health` only), so the page still showed "In-store sales coming soon." After a reload it went to `/admin/login`, and every API call gets 401. The server ends the session as designed. The tab only finds out at its next API call. This is not a defect.
- **B. "context 2 on login after sign out"**: my script waited the wrong way. With `waitForURL`, context 2 reached `/admin/login`, and context 1 was signed out.
- **m-1 tab switch**: Playwright's `bringToFront` fires neither `focus` nor `visibilitychange`, headless or headed. It reports every page as `visible/true`, so tab B stayed held. A dispatched `window` `focus` event released it. That shows the listener works. A real manual tab switch was not reproduced.

## 3. Bugs

| Severity | Count |
| --- | --- |
| P0 | 0 |
| P1 | 0 |
| P2 | 0 |
| P3 | 2 (open, optional) |

**BUG-001 (P3, accessibility): keyboard focus is lost when the reset form closes.** `kanung-frontend/src/pages/StaffPage.tsx:171-185, 250`. Repro: on Staff, Tab to "Set new password for X", press Enter, then either Tab to Cancel and press Enter, or type a valid password and press Enter. Expected: focus returns to that row's "Set new password" button. Actual: `document.activeElement` is `BODY`, so a keyboard or screen reader user starts again from the top of the page. Possible fix: keep a ref to the button and focus it in `onDone`.

**BUG-002 (P3, cosmetic): the Staff page pans sideways at 375 px.** `StaffPage.tsx:92` and `:101`. Repro: at a 375 px viewport, sign in as ADMIN and open Staff. Expected: only the table scrolls, inside its `overflow-x-auto` wrapper (which works: client 327, scroll 702). Actual: `document.scrollWidth` is 490. The absolutely positioned `sr-only` "Actions" header span escapes the wrapper, because the wrapper is not a positioned element. The page can then be dragged about 115 px into empty space. This probably predates the feature (staff-login never tested Staff at 375), and the wider Actions column makes it show. Possible fix: add `relative` to the wrapper div. Screenshot: `lf-08-staff-375.png`.

## 4. Compatibility

| Browser / device | Status |
| --- | --- |
| Chrome stable, 1280x800 | Pass |
| Chrome stable, 375x740 (Change password page, Staff page) | Change password page passes. Staff page: BUG-002 |
| Firefox, Safari, Edge | Not tested |

## Gate 1

- [x] Unit tests all pass: `npm test` exit code 0, 221/0/0.
- [x] Coverage ≥ 70%: backend lines 97.6%, branches 91.37%.
- [x] No P0/P1 bugs: 0 and 0, with 2 open P3.
- [x] E2E written and passing: `npm run e2e` exit code 0, 1/0/0, and it runs in the CI `e2e` job.
- [x] Integration tests pass: the `*.db.test.ts` files against the in-memory replica set, part of the 221.

**Verdict: ✅ Pass (可以发布). Gate 1 is 5 of 5.** BUG-001 and BUG-002 can be fixed in a follow-up.

## Screenshots (folder `C:\Users\NABRAJ\AppData\Local\Temp\claude\s\607035915571\scratchpad\qa\`)

- `lf-01-manager-menu.png`, `lf-02-staff-reset.png`, `lf-03-change-errors.png`, `lf-04-tabB-released.png`
- `lf-05-focus-reset-btn.png`, `lf-06-focus-change-page.png`, `lf-07-change-375.png`, `lf-08-staff-375.png`, `lf-09-tabB-headed.png`

## Not covered

- A real manual tab switch for m-1 (the browser tool limit is in 2.1). The m-2 race in the browser (covered by backend tests only). The 429 limit on the change page in the browser. Firefox and Safari.

## Status

**STATUS**: DONE_WITH_CONCERNS
**REASON**: Gate 0 is green and Gate 1 is 5 of 5, with no P0 to P2 bugs. Two optional P3s are open: focus loss after the reset form closes, and the Staff page panning at 375 px. m-1 was verified with a dispatched focus event, not a real tab switch.
