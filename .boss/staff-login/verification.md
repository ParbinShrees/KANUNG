# Verification: staff-login

## pm — PASS

- Checker: 6 rules passed, 0 failed
- Verifier: independent (round 1 FAIL on "Priority is justified": the summary line contradicted the table. The PM fixed only that line. Round 2 PASS.)

| Requirement | Verdict | Evidence |
| ----------- | ------- | -------- |
| Requirement layering | PASS | `prd.md:49` R-10 "Latent \| P0 \| Derived: with no active admin nobody can manage staff…" |
| Acceptance criteria | PASS | `prd.md:63` "**Given** a wrong password… **Then** the response is 401, error code `INVALID_CREDENTIALS`" |
| Priority is justified | PASS | `prd.md:10` "MVP is every P0 row (R-1 to R-11, R-13 and R-14). R-12… is the only P1 row." |
| Clear boundary | PASS | `prd.md:207` "## Out of scope (not doing)" |
| No unresolved placeholders | PASS | No TBD or TODO found. Open questions have defaults (`prd.md:255`) |
| Failure paths | PASS | `prd.md:80` "a 6th attempt… 429"; `prd.md:164` "at most one succeeds" |
| Summary first | PASS | `prd.md:3` "## Summary", 5 bullets |
| No unverifiable wording | PASS | No "optimize", "improve experience" or similar found |
| No implementation in requirements | PASS | `prd.md:174` "as the architect decides" |
| No guessed scale data | PASS | `prd.md:244` A-4 is stated as an assumption, with its impact |

Note: some priority-basis cells give value only and leave out cost (`prd.md:47`, `prd.md:53`). This does not fail the check.

Waived: none

## architect — PASS

- Checker: 4 rules passed, 0 failed
- Verifier: independent (round 1 FAIL on "Matches the PRD": validation left out the query string (R-11). The architect added `query` and three small fixes. Round 2 PASS.)

| Requirement | Verdict | Evidence |
| ----------- | ------- | -------- |
| Choices backed by research | PASS | `architecture.md:20` "`jsonwebtoken`, `jose`, hand-written HMAC with `node:crypto`" |
| Complete contract | PASS | `architecture.md:113-121` endpoint table; `:132` the only error shape; `:136-155` error codes |
| Matches the PRD | PASS | Every P0 traces to a section, e.g. R-11 `:23` "`validate({ body?, params?, query? })`"; R-10 `:55-60` |
| Risks can be judged | PASS | `architecture.md:175-183` each row has a trigger and a response |
| No open items | PASS | No TBD; shortcuts are named at `:53` and `:128` |
| Summary rules | PASS | `architecture.md:3-10`, 5 points |
| No new framework without research | PASS | `:10` "one, `jose`", compared at `:20` |
| No "best practice" as a reason | PASS | Every reason is specific |
| No skipped research | PASS | `:14` research comes before `:27` overview |
| Names exist in the repo or are marked new | PASS | `createApp`, `inTransaction`, `ensureIndexes` and `Role` were checked against the code |
| No MongoDB-only behavior in the main path | PASS | `:104` Boolean is portable; MySQL affected-row caveat recorded in Risks `:177` |

Unverifiable: the jose v6 package facts and Prisma's MySQL `updateMany` count (Task 13).
Notes for dev: the frontend areas `stock` and `appearance` map to the `stockMove` and `settings` keys in `ACCESS`. The summary at `:9` overstates MySQL parity, and `:177` gives the actual caveat.

Waived: none

## dev — WAIVED (one pre-existing item, waived by the owner)

- Checker: not applicable (the dev stage has no document; Gate 0 commands were run instead)
- Verifier: independent, round 1 (commits `f16ae0b..a3c88b8`)

| Requirement | Verdict | Evidence |
| ----------- | ------- | -------- |
| Gate 0: typecheck | PASS | `npm run typecheck` exit 0 |
| Gate 0: lint | PASS | `npm run lint` exit 0 |
| Gate 0: tests | PASS | `npm test` exit 0, 11 files, 148 tests |
| Gate 0: build | PASS | `npm run build` exit 0 |
| Gate 0: no known high-severity vulnerabilities | FAIL | `npm audit --audit-level=high` exits 1: 4 high in `effect` and `deepmerge-ts`, pulled in by the Prisma CLI (`prisma` → `@prisma/config`). They were there before this feature (recorded in the log at the Vitest 5 upgrade). The only fix is Prisma 7, which has no MongoDB support. This feature added only `jose` |
| Task 1 tests | PASS | `tests/errors.test.ts:42` StockError mapping; `:60` 500 without a leak; `:79` malformed JSON |
| Task 2 tests | PASS | `tests/users.db.test.ts:33` backfill; `:49` no passwordHash |
| Task 3 tests | PASS | `tests/auth.db.test.ts:76` same body for unknown email and wrong password; `:264` SESSION_EXPIRED; `tests/roles.db.test.ts:43` role matrix |
| Task 4 tests | PASS | `tests/staff.db.test.ts:310` concurrent demotions leave exactly one active admin |
| Task 5 (code) | PASS | `lib/api.ts:34` `credentials: "include"`; `LoginPage.tsx:54` password cleared |
| Task 6 (code) | PASS | `StaffPage.tsx:21` LAST_ADMIN message; `:177` EMAIL_TAKEN by the email field |
| Task 7 | PASS | commit `a3c88b8` |
| Security: passwordHash never leaves the server | PASS | `user.repository.ts:8-15` `publicUserSelect` |
| Security: cookie flags | PASS | `middleware/auth.ts:25-31` |
| Security: login rate limit | PASS | `auth.service.ts:65` key is IP plus email, checked before bcrypt |
| Security: last-admin guard | PASS | `staff.service.ts:47-48` |
| Security: user read on every request | PASS | `middleware/auth.ts:47-49` |
| Layering and entry validation | PASS | `routes/staff.routes.ts:13-24`; services call only repositories |

Unverifiable:
- Tasks 5 and 6 at runtime, plus accessibility and responsive layout. These need the browser walk-through in QA.
- TDD order. Each commit holds a task's tests and its code together.
- Frontend component tests. None exist (architecture Risk 5).

Waived: Gate 0 "no known high-severity vulnerabilities" (4 Prisma CLI advisories). Owner, 2026-12-12: "I accept the recommended answers in Questions and answers." The recommended answer was to accept this as a known risk until Task 13.

## review (code review of `f16ae0b..a3c88b8`) — PASS

- Checker: 5 rules passed, 0 failed (round 1 failed "single-verdict": the line read "approve with fixes (有条件通过)". The Tech Lead reworded it.)
- Verifier: independent (round 1 FAIL: `kanung-backend/package.json` was in neither the "read" nor the "not reviewed" list. The Tech Lead added it and gave the test command with its exit code. Round 2 PASS.)

| Requirement | Verdict | Evidence |
| ----------- | ------- | -------- |
| Summary first, one verdict | PASS | `code-review.md:5` "**Verdict: approved with conditions**. 0 blockers, 1 major, 5 minor." |
| Scope reproducible | PASS | `code-review.md:11-12`; `git diff --shortstat` gives 49 files, +2601/-70 |
| Findings locatable | PASS | M-1 and m-1 to m-5 each have a severity, path:line, scenario and fix |
| Evidence is real | PASS | Every citation matches `git show a3c88b8:<path>`. The M-1 race is real: `auth.service.ts:66` check, then awaits, then `:76` fail |
| Test claim | PASS | `code-review.md:7` "exit 0, 11 files, 148 tests". The same count was seen by the dev-stage verifier's `npm test` at `a3c88b8`. CI run 48982906855 passed |
| No general criticism without path:line | PASS | Every negative finding cites a line |
| Every unreviewed file listed | PASS | `code-review.md:13` names the 6 unreviewed files, and test files are marked as skimmed |

Waived: none

## qa — WAIVED (one item, waived by the owner)

- Checker: 6 rules passed, 0 failed (round 1 failed "exit-code" on wording: "exit 0" became "exit code 0")
- Verifier: independent.
  - Round 1 FAIL: the test mix was not explained; the report said the E2E question was already in the log before it was; and the commit line was out of date.
  - Round 2: those three were fixed. The only remaining FAIL is the Gate 1 E2E item.

| Requirement | Verdict | Evidence |
| ----------- | ------- | -------- |
| Evidence has command, exit code, counts and failures | PASS | `qa-report.md:78` "`npm test` \| 0 \| 152 / 0 / 0"; the verifier's re-run matched |
| Re-run typecheck, lint, build | PASS | all exit code 0 |
| Coverage | PASS | `qa-report.md:92-95` 96.09 / 88.81 / 96.84 / 97.17%, matched on re-run |
| Test mix explained | PASS | `qa-report.md:84` 38 unit / 114 integration / 0 E2E, reason at `:86` |
| Browser walk claims | PASS | `walk.log` "TOTAL 72 PASS 70 FAIL 2". Both failures were script timing, and a focused re-run shows both work |
| Security cases | PASS | `qa-report.md:66-69` and `:31` |
| Gate 1: unit tests | PASS | 152/0/0 |
| Gate 1: coverage ≥ 70% | PASS | lines 97.17% |
| Gate 1: no P0/P1 | PASS | 0 P0, 0 P1. The one P3 (BUG-001) is fixed in `27adc29` |
| Gate 1: E2E written and passing | FAIL | `qa-report.md:130`: no committed E2E test. The owner is asked at `progress-log.md:70` (planned as Next steps item 7) |
| Gate 1: integration tests | PASS | 6 `*.db.test.ts` files, 114 tests |
| All prohibitions (no unrun claims, no skips counted, no DONE while failing, no weakened tests, no hidden mocks) | PASS | report status REVISION_NEEDED (`qa-report.md:158`); no test files changed |

Unverifiable:
- The BUG-001 re-check counts: no console log was saved, only the screenshot `12-focus-fixed.png`.
- `walk.mjs` does not set a failing exit code, so the counts in `walk.log` are the evidence.

Waived: Gate 1 "E2E written and passing" for staff login. Owner, 2026-12-12: "I accept the recommended answers in Questions and answers." The recommended answer was to waive it here and build the Playwright smoke test in Next steps item 1b.
