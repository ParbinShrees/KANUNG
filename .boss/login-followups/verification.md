# Verification: login-followups

## architect — PASS

- Checker: 4 rules passed, 0 failed
- Verifier: independent, 3 rounds.
  - Round 1 FAIL: `requireAuth` checked `sv` before `active`, which would break the staff-login `ACCOUNT_DISABLED` contract. The L-9 check "never reads .env" could not be tested as written.
  - Round 2 FAIL: two internal contradictions (the cookie-clearing rule; Playwright retries on a stateful server).
  - Round 3 PASS.

| Requirement | Verdict | Evidence |
| ----------- | ------- | -------- |
| Choices backed by research | PASS | `architecture.md:36-41`, 2-3 options per choice |
| Contract complete | PASS | `:119` `/api/auth/password`; `:129` `PASSWORD_CHANGE_REQUIRED` 403 |
| Aligned with requirements (1b plus Q-1 to Q-6; no PRD by design) | PASS | `:16`; Q-1 to L-7 `:64`, Q-2 to L-4 `:56`, Q-3 to L-1..L-3 `:45-56`, Q-5 to L-8 `:66`, Q-6 to L-5/L-6 `:58-62`, smoke test `:186-191` |
| Risks have a trigger and a response | PASS | `:165-172` |
| No open items | PASS | no TBD |
| Summary at the top | PASS | `:3-10` |
| No new framework without research | PASS | `@playwright/test` researched at `:39` |
| No "best practice" as a reason | PASS | reasons are specific |
| Research before design | PASS | §1 `:32` before §2 `:43` |
| Named items exist or are marked new | PASS | checked against `src/`, `prisma/`, `tests/setup`, the frontend and CI |
| Keeps ACCOUNT_DISABLED for inactive users | PASS | `:50` active check before the `sv` check |
| Internally consistent | PASS | `:47` cookie rule; `:147` `retries: 0`; `:56` return shapes; `:20` L-1 |
| MySQL-friendly | PASS | `:29` Int and Boolean only; `:54` conditional increment |
| Tests never touch the owner's database | PASS | `:136` `DATABASE_URL` set before any dynamic import; `kanung_test` guard |

Unverifiable: L-9 "`npm run e2e` passes in CI" (checked in the dev and qa stages).
Notes for dev: existing tests that must change once the token holds `sv`: `auth.db.test.ts:399` claim list; the `signToken` helper at `:20-21` needs `sv`, or the expired test gets UNAUTHENTICATED; `staff.db.test.ts` `STAFF_KEYS`; and the `auth.db.test.ts:39` login body.

Waived: none

## dev — PASS

- Gate 0 (run by the verifier): typecheck 0, lint 0, `npm test` 219/219, `npm run e2e` 1/1 on the in-memory `kanung_test`; CI run 48993702361 on a64c105: `check` and `e2e` succeeded.
- Verifier: independent.

| Requirement | Verdict | Evidence |
| --- | --- | --- |
| L-1 sv in token, checked on every request | PASS | `auth.service.ts` signs and requires `sv`; `middleware/auth.ts` compares it; `auth.db` old/missing/fractional sv tests |
| L-2 logout ends the session | PASS | conditional increment in `endSessions`; `auth.db` copied-cookie, garbage-cookie and stale-logout tests |
| L-3 deactivate, reactivate, role change | PASS | `staff.service.updateStaff` increments after the no-op return; `staff.db` tests incl. m-1 and concurrent last admin |
| L-4 admin sets new password | PASS | `staff.service.setStaffPassword` (own id 403, 404, flag set); `staff.db` L-4 block |
| L-5 change my password | PASS | `auth.service.changePassword`, key `password|<id>` counted before await; `auth.db` L-5 block incl. 429 |
| L-6 must change password, deny by default | PASS | `requireAuth` option defaults to false; only `/me` and `/auth/password` opt out; `RequireAuth` redirect; e2e steps 1 and 4 |
| L-7 common passwords refused | PASS | `password-policy.ts`, used on create, reset and change; unit and db tests; e2e step 1 |
| L-8 MANAGER on POS, not payments | PASS | `access.ts`; `roles.db` matrix and `areasFor` test |
| L-9 Playwright, local and CI | PASS | `npm run e2e` exit 0; CI `e2e` job green; `e2e-server.ts` sets `DATABASE_URL` before dynamic imports |
| L-10 existing data, MySQL types | PASS | Int/Boolean defaults, `$exists:false` backfill; `users.db` tests |
| L-11 `/unslop` on both password screens | UNVERIFIABLE | Only the author's log entry; the owner can look at the two screens |

Notes: `startTestDatabase` lives in `tests/helpers/`, not `tests/setup/` (same behaviour). The MANAGER menu is covered by role tests, not by the browser test.

Unverifiable: L-11. Waived: none

## review — PASS

- Checker: 5/5 (`code-review.md`). Verifier: independent, read-only; re-ran `npm test` (219/219).

| Requirement | Verdict | Evidence |
| --- | --- | --- |
| Summary first, one verdict | PASS | "Verdict: approved. 0 critical, 0 major, 3 minor" |
| Scope reproducible | PASS | base e3b1c50, head c23dcc9, 40 files incl. both package files, matches `git diff --stat` |
| Findings real, located, with fixes | PASS | m-1 `RequireAuth.tsx:36-38`; m-2 `auth.service.ts:98-105` + `user.repository.ts:60-62` (update by id, no sv guard); m-3 no root typecheck for `e2e/` |
| Severities and verdict consistent | PASS | all three minor; no critical/major, so approved |
| Nothing critical or major missed | PASS | spot-checked the requireAuth gate, changePassword, setStaffPassword, the 403 handler, e2e database safety and the CI job |

Unverifiable: none. Waived: none
