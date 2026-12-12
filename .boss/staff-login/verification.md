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
