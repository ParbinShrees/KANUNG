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
