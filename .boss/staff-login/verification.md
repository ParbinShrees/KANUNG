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
