# PRD — Staff Login, Roles and Shared API Conventions

## Summary

> Downstream agents: read this section first, then the details.
- **Core goal**: Only authorized, active staff can reach the back office, each seeing and doing only what their role allows. The same change fixes the API conventions every later task relies on.
- **Target users**: Shop staff in four roles (ADMIN, MANAGER, CASHIER, STAFF). Customers are guests and have no accounts.
- **Key features**: (1) login, logout, "who am I" with a cookie session and a login rate limit; (2) role-based access on every protected API route; (3) protected `/admin` area with `/admin/login` and a role-aware menu; (4) ADMIN-only Staff page (list, add, change role, deactivate, reactivate) with a last-active-admin guard; (5) one error format, request validation, money in paisa, UTC timestamps.
- **Technical constraints**: Production database is MySQL, so nothing may depend on MongoDB-only behavior. `StockError` codes must map onto the new error format. The seed admin keeps working unchanged.
- **Priority**: MVP is every P0 row (R-1 to R-11, R-13 and R-14). R-12 (no account enumeration) is the only P1 row. Password reset, the verification queue and customer accounts are excluded.

## Overview

The shop owner and staff need a back office that strangers cannot use, where a cashier cannot change settings and a stock clerk cannot see reports. Today `/admin` is open to anyone and no API route checks who is calling. This change adds sign-in, role checks, and staff management, plus the shared conventions (error shape, validation, money, time) that all later features reuse so they are not retrofitted.

## Role rights

Rights come from the progress log (Task 9). Every protected route belongs to exactly one area below. Later tasks attach their routes to these areas.

| Area | ADMIN | MANAGER | CASHIER | STAFF |
| --- | :-: | :-: | :-: | :-: |
| Settings, themes, appearance | yes | no | no | no |
| Staff management | yes | no | no | no |
| Products (add, edit, archive) | yes | yes | no | no |
| Stock in/out and adjustments | yes | yes | no | yes (in/out only) |
| Orders (view, update status) | yes | yes | no | no |
| Reports | yes | yes | no | no |
| POS (in-store sales) | yes | no | yes | no |
| Payment verification | yes | no | yes | no |
| Own profile (`/api/auth/me`, logout) | yes | yes | yes | yes |

Note: ADMIN has "everything", so ADMIN is allowed in every area. Stock adjustments (signed corrections) are not "in/out", so STAFF is refused there (see Assumptions A-5).

## Requirements

Layer: Explicit (stated by the owner), Implicit (derived), Latent (not asked, but a security or later-task need), Delight.

| ID | Requirement | Layer | Priority | Priority basis |
| --- | --- | --- | --- | --- |
| R-1 | Staff sign in with email and password | Explicit | P0 | Nothing else works without it; low cost |
| R-2 | Session stays active via cookie and can be ended; `GET /api/auth/me` returns the current staff member | Explicit | P0 | Needed by the React app on every page load |
| R-3 | Login attempts are rate limited | Explicit | P0 | Blocks password guessing; low cost |
| R-4 | Protected API routes require a valid session (`requireAuth`) | Explicit | P0 | Without it the whole back office is open |
| R-5 | Protected API routes enforce the role matrix (`requireRole`) | Explicit | P0 | Core of "roles"; cashier and stock clerk must be limited |
| R-6 | `/admin` is protected in the browser; signed-out users go to `/admin/login`; menu hides entries the role cannot use; logout button | Explicit | P0 | The owner's visible result |
| R-7 | ADMIN can list staff and add a staff member (name, email, initial password, role) | Explicit | P0 | Needed so cashier, manager and stock accounts exist |
| R-8 | ADMIN can change a staff member's role | Explicit | P0 | Same as R-7 |
| R-9 | ADMIN can deactivate and reactivate staff; deactivated staff cannot sign in and their open sessions stop working | Explicit | P0 | Staff leave; access must end immediately |
| R-10 | The last active ADMIN cannot be demoted or deactivated | Latent | P0 | Derived: with no active admin nobody can manage staff or settings, and the only fix is editing the database by hand |
| R-11 | Shared API conventions: single error format, request validation, money in paisa, timestamps in UTC ISO 8601 | Explicit | P0 | Every later endpoint depends on it; cheap now, expensive to retrofit |
| R-12 | Wrong password and unknown email give the same response, so the API does not reveal which emails exist | Latent | P1 | Derived from the login failure scenarios; stops account enumeration |
| R-13 | Session lifetime is limited, and a role change or deactivation takes effect on the next request without waiting for the session to expire | Implicit | P0 | Derived from R-9: "existing sessions stop working" |
| R-14 | The sign-in cookie cannot be read by page scripts, is not sent on cross-site requests, and is Secure in production | Explicit | P0 | Stated by the owner |

## Acceptance scenarios

All error responses below use the format in R-11. "Error code X" means `{ "error": { "code": "X", "message": <text>, "details": <value or null> } }` with the stated HTTP status.

### R-1 Sign in

- **Given** an active staff member with a correct email and password **When** they `POST /api/auth/login` **Then** the response is 200 with the staff member's `id`, `name`, `email` and `role` (no password hash), and a session cookie is set.
- **Given** the email is typed with different letter case or surrounding spaces **When** they sign in with the correct password **Then** sign-in succeeds (emails are matched ignoring case and spaces).
- **Given** a wrong password for an existing email **When** they sign in **Then** the response is 401, error code `INVALID_CREDENTIALS`, and no cookie is set.
- **Given** an email that does not exist **When** they sign in **Then** the response is 401, error code `INVALID_CREDENTIALS`, with the same message and the same shape as the wrong-password case (a test compares the two bodies and they are equal).
- **Given** a deactivated staff member with the correct password **When** they sign in **Then** the response is 403, error code `ACCOUNT_DISABLED`, and no cookie is set.
- **Given** a deactivated staff member with a wrong password **When** they sign in **Then** the response is 401 `INVALID_CREDENTIALS` (the disabled status is not revealed without the correct password).
- **Given** an empty body, a missing email or password, or an email that is not an email **When** they sign in **Then** the response is 400, error code `VALIDATION_ERROR`, and `details` lists the offending fields.
- **Given** the seeded admin from `.env` **When** they sign in with the seed credentials **Then** sign-in succeeds and the role is `ADMIN`.

### R-2 Session, "who am I", logout

- **Given** a valid session **When** the client calls `GET /api/auth/me` **Then** the response is 200 with the same fields as login.
- **Given** no cookie **When** `GET /api/auth/me` is called **Then** the response is 401, error code `UNAUTHENTICATED`.
- **Given** a valid session **When** the client calls `POST /api/auth/logout` **Then** the response is 204 or 200, the cookie is cleared, and a following `GET /api/auth/me` returns 401.
- **Given** no session **When** `POST /api/auth/logout` is called **Then** it still succeeds (logging out twice is harmless).
- **Given** a session that was logged out **When** a copy of the old cookie value is replayed before it expires **Then** the result is as described in Open question Q-3 (default: it still works until expiry, because sessions are stateless; see A-3).

### R-3 Login rate limit

- **Given** 5 failed login attempts for the same email from the same IP within one minute **When** a 6th attempt is made (even with the correct password) **Then** the response is 429, error code `RATE_LIMITED`, with a `Retry-After` header in seconds.
- **Given** the limit was hit for one email **When** the same IP signs in with a different email **Then** that attempt is judged on its own count and is not blocked.
- **Given** the limit was hit for an email from one IP **When** another IP signs in with that email and the correct password **Then** sign-in succeeds.
- **Given** the limit was hit **When** one minute has passed **Then** sign-in works again.
- **Given** a successful login **When** it is followed by more attempts **Then** successful logins do not count toward the limit.
- **Given** the limit is hit **Then** `details` includes `retryAfterSeconds`, and the page shows the wait time (see R-6).

### R-4 Authentication on protected routes

- **Given** any protected API route and no cookie **When** it is called **Then** 401 `UNAUTHENTICATED`.
- **Given** a cookie whose token has expired **When** a protected route is called **Then** 401 `SESSION_EXPIRED`, and the cookie is cleared.
- **Given** a cookie whose token was altered (payload changed or signature wrong) **When** a protected route is called **Then** 401 `UNAUTHENTICATED`, and the response does not say whether the signature or the payload was wrong.
- **Given** a token signed with a different secret **When** a protected route is called **Then** 401 `UNAUTHENTICATED`.
- **Given** a valid token for a staff member who has since been deleted from the database **When** a protected route is called **Then** 401 `UNAUTHENTICATED`.
- **Given** the public routes `GET /api/health` and `POST /api/auth/login` **When** called with no cookie **Then** they work (they are not protected).

### R-5 Role checks (each role allowed and refused)

Tests run each row against one representative route per area (a small test-only route is acceptable until real routes exist).

- **Given** a signed-in ADMIN **When** they call a route of any area **Then** it is allowed (200 or the route's own success code).
- **Given** a signed-in MANAGER **When** they call a Products, Stock, Orders or Reports route **Then** it is allowed.
- **Given** a signed-in MANAGER **When** they call a Settings/themes, Staff, POS or Payment verification route **Then** 403, error code `FORBIDDEN`.
- **Given** a signed-in CASHIER **When** they call a POS or Payment verification route **Then** it is allowed.
- **Given** a signed-in CASHIER **When** they call a Products, Stock, Orders, Reports, Settings or Staff route **Then** 403 `FORBIDDEN`.
- **Given** a signed-in STAFF **When** they call a stock-in or stock-out route **Then** it is allowed.
- **Given** a signed-in STAFF **When** they call a stock adjustment, Products, Orders, Reports, POS, Payment verification, Settings or Staff route **Then** 403 `FORBIDDEN`.
- **Given** a 403 response **Then** the message does not list which roles would be allowed.
- **Given** the role of a signed-in staff member is changed by an ADMIN **When** that member makes their next request with the old cookie **Then** the new role applies (see R-13).

### R-6 Browser: login page, protected layout, menu, logout

- **Given** a signed-out visitor **When** they open `/admin`, `/admin/staff` or `/admin/pos` **Then** they are redirected to `/admin/login`, and after signing in they land on the page they first asked for.
- **Given** the login page **When** the visitor enters a correct email and password **Then** they are taken to `/admin` and see their name and a logout button.
- **Given** the login page **When** the password is wrong **Then** the page shows one message ("Email or password is incorrect") next to the form, the password field is cleared, and the email is kept.
- **Given** the login page **When** the account is deactivated **Then** the page shows that the account is disabled and to ask an administrator.
- **Given** the login page **When** the rate limit is hit **Then** the page shows how many seconds to wait, and the sign-in button is disabled until then.
- **Given** the login page **When** the form is submitted with an empty field **Then** the page shows which field is missing and no request is sent.
- **Given** a signed-in visitor **When** they open `/admin/login` **Then** they are sent to `/admin`.
- **Given** a signed-in ADMIN **Then** the menu shows every admin entry including Staff.
- **Given** a signed-in MANAGER **Then** the menu hides Staff, Appearance/Settings, POS and Payment verification.
- **Given** a signed-in CASHIER **Then** the menu shows only POS and Payment verification.
- **Given** a signed-in STAFF **Then** the menu shows only Stock.
- **Given** any role **When** they type the URL of a page their menu hides **Then** they see a "You do not have access" page (not a blank screen, not the page), and the API would refuse the data anyway.
- **Given** a signed-in user **When** they click Logout **Then** they are returned to `/admin/login`, and pressing the browser Back button does not show protected data.
- **Given** a signed-in user whose session expires or is cancelled while the page is open **When** the next API call returns 401 **Then** the app moves to `/admin/login` with a short "Please sign in again" message.
- **Given** the page is loading and `GET /api/auth/me` has not answered yet **Then** the page shows a loading state, not the login page and not protected content.
- **Given** the API cannot be reached **Then** the page shows a "Cannot reach the server" message and does not claim the user is signed out.

### R-7 Staff page: list and add (ADMIN only)

- **Given** a signed-in ADMIN **When** they open `/admin/staff` **Then** they see all staff with name, email, role, status (active or deactivated) and created date, never a password or hash.
- **Given** no staff other than the seeded admin **Then** the list shows that one row (never an empty list), and the page offers "Add staff".
- **Given** the add form with a name, a new email, an initial password of at least 8 characters and a role **When** the ADMIN submits **Then** the staff member appears in the list as active, and can sign in with that password.
- **Given** an email that already exists (compared ignoring case) **When** the ADMIN submits **Then** 409, error code `EMAIL_TAKEN`, and the form shows it next to the email field.
- **Given** a password shorter than 8 characters, an invalid email, an empty name, or a role that is not one of the four **When** submitted **Then** 400 `VALIDATION_ERROR` with the fields in `details`.
- **Given** a non-ADMIN role calls `GET` or `POST /api/staff` **Then** 403 `FORBIDDEN`, and the Staff page itself is not shown (R-6).
- **Given** the response of the staff list or add **Then** it never contains `passwordHash`.

### R-8 Change role

- **Given** an ADMIN and another active staff member **When** the ADMIN changes the role to a different valid role **Then** the list shows the new role and the next request from that member uses it (R-13).
- **Given** the role sent is the same as the current one **When** submitted **Then** it succeeds without change (idempotent).
- **Given** a role value outside the four **Then** 400 `VALIDATION_ERROR`.
- **Given** an unknown staff id **Then** 404 `NOT_FOUND`.
- **Given** a non-ADMIN caller **Then** 403 `FORBIDDEN`.
- **Given** two ADMINs exist **When** one ADMIN changes their own role to MANAGER **Then** it succeeds (another active admin remains), and the page then treats them as a MANAGER on the next request.

### R-9 Deactivate and reactivate

- **Given** an active staff member **When** the ADMIN deactivates them **Then** the list shows them as deactivated.
- **Given** a deactivated member **When** they sign in with the correct password **Then** 403 `ACCOUNT_DISABLED` (see R-1).
- **Given** a staff member with an open session **When** the ADMIN deactivates them **Then** their next request with the old cookie gets 401, and the cookie is cleared (the response code for this case is `ACCOUNT_DISABLED`, status 401).
- **Given** a deactivated member **When** the ADMIN reactivates them **Then** they can sign in again with their existing password.
- **Given** deactivating or reactivating a member who is already in that state **Then** it succeeds without change.
- **Given** a deactivated member **Then** their past stock movements, orders and payment records remain unchanged and still show their name.
- **Given** an unknown id **Then** 404 `NOT_FOUND`; a non-ADMIN caller gets 403 `FORBIDDEN`.
- **Given** an ADMIN deactivates their own account while another active ADMIN exists **Then** it succeeds, and they are signed out on the next request.

### R-10 Last active ADMIN guard

- **Given** exactly one active ADMIN **When** anyone tries to change that ADMIN's role to another role **Then** 409, error code `LAST_ADMIN`, and the role is unchanged.
- **Given** exactly one active ADMIN **When** anyone tries to deactivate that ADMIN **Then** 409 `LAST_ADMIN`, and the account stays active.
- **Given** two ADMINs where one is already deactivated (so one active ADMIN) **When** the remaining active ADMIN is demoted or deactivated **Then** 409 `LAST_ADMIN` (deactivated admins do not count).
- **Given** two active ADMINs **When** both requests (demote A and demote B) arrive at the same moment **Then** at most one succeeds and at least one active ADMIN remains (a concurrency test; the loser gets `LAST_ADMIN`).
- **Given** the page **When** `LAST_ADMIN` is returned **Then** it shows the message "At least one active administrator is required", and the control stays as it was.
- **Given** one active ADMIN and a deactivated ADMIN **When** the ADMIN reactivates the other ADMIN **Then** it succeeds (guard applies only to removing admin rights).

### R-11 Shared API conventions

- **Error format.** **Given** any failing API call (validation, 401, 403, 404, 409, 429, a thrown `StockError`, or an unexpected server error) **Then** the body is exactly `{ "error": { "code": <string>, "message": <string>, "details": <object, array or null> } }` and the status matches the table below. There is no other error shape anywhere in the API.
- **Unexpected errors.** **Given** an unexpected exception **Then** 500, code `INTERNAL_ERROR`, a generic message, and no stack trace, database text or file path in the body or in `details`.
- **Unknown route.** **Given** a request to a path that does not exist **Then** 404 with code `NOT_FOUND` in the same format (not an HTML page).
- **Malformed JSON.** **Given** a request body that is not valid JSON **Then** 400 `VALIDATION_ERROR`.
- **Validation.** **Given** a route with a validation rule **When** the body, query string or path parameter breaks it **Then** 400 `VALIDATION_ERROR`, the route handler is not run, and `details` lists each problem with the field name and a short reason. Unknown extra fields are not saved (they are ignored or rejected, as the architect decides; the test checks that a `role` field sent to the login route changes nothing).
- **StockError mapping.** **Given** the stock service raises each code **Then**:

| Source code | HTTP status | API code |
| --- | --- | --- |
| `INVALID_QUANTITY` | 400 | `INVALID_QUANTITY` |
| `VARIANT_NOT_FOUND` | 404 | `VARIANT_NOT_FOUND` |
| `INSUFFICIENT_STOCK` | 409 | `INSUFFICIENT_STOCK` (details carry the available quantity) |
| `NO_ACTIVE_RESERVATION` | 409 | `NO_ACTIVE_RESERVATION` |

- **Other codes defined here**: `VALIDATION_ERROR` 400, `UNAUTHENTICATED` 401, `SESSION_EXPIRED` 401, `INVALID_CREDENTIALS` 401, `ACCOUNT_DISABLED` 403 on login or 401 on an existing session, `FORBIDDEN` 403, `NOT_FOUND` 404, `EMAIL_TAKEN` 409, `LAST_ADMIN` 409, `RATE_LIMITED` 429, `INTERNAL_ERROR` 500.
- **Money.** **Given** any API response that contains an amount (price, cost, total, subtotal, discount, stock value) **Then** the value is a whole number of paisa (Rs 999 is `99900`), never a decimal and never a string. A test scans response bodies for decimal money values. The shared convention is written down once so later endpoints follow it.
- **Timestamps.** **Given** any API response that contains a date and time **Then** it is an ISO 8601 string in UTC ending in `Z`, for example `2026-12-12T09:30:00.000Z`. The browser converts to local time for display only.
- **Health route.** **Given** `GET /api/health` **Then** it keeps working as today, its success body is unchanged, and its failure (503) also uses the error format.

### R-12 No account enumeration

- Covered by the two R-1 scenarios that compare the unknown-email and wrong-password responses. Additionally: **Given** an unknown email **When** login is attempted **Then** the response time is not obviously shorter than for a known email (the password hash is still compared against a dummy hash; a test checks that the comparison runs, not the exact timing).

### R-13 Session lifetime and live checks

- **Given** a session older than the session lifetime (A-2) **When** used **Then** 401 `SESSION_EXPIRED`.
- **Given** a valid session **When** the staff member is deactivated, deleted, or has their role changed **Then** the very next protected request reflects it (the staff record is read on every protected request, not trusted from the token alone).
- **Given** a fresh login **Then** the cookie lifetime equals the session lifetime.

### R-14 Cookie properties

- **Given** a successful login **Then** the `Set-Cookie` header has `HttpOnly`, `SameSite=Lax`, `Path=/`, and an expiry equal to the session lifetime.
- **Given** `NODE_ENV=production` **Then** the cookie also has `Secure`; **given** development **Then** it does not (so `http://localhost` works).
- **Given** the response body of login or `me` **Then** the token is not present in the body (only in the cookie).
- **Given** a cross-site `POST` that carries the cookie **Then** it is not sent by the browser because of `SameSite=Lax`. State-changing routes use POST, PATCH or DELETE only, never GET (so Lax is enough); the test checks that no GET route changes data.
- **Given** the browser app **Then** it never stores the token in `localStorage` or `sessionStorage`.

## Out of scope (not doing)

- **Payment verification queue and screens** (Task 7 / Task 9 later part). Only the CASHIER role right to reach that area is set here.
- **Password reset or "forgot password" by email.** No email sending exists yet. A staff member who forgets a password cannot be re-added under the same email (emails are unique); see Open question Q-2 for the owner's choice.
- **Customer accounts.** Customers check out as guests.
- **The shared visual design system.** The login and Staff pages are plain but tidy; the design tokens and shared components come in the next step. The `/unslop` skill is run on these two pages as the working rules require.
- **Two-factor authentication, single sign-on, "remember me", login by phone number.**
- **Email notifications** (welcome email, sign-in alert).
- **Audit log of staff changes** (who changed which role). The record of who did stock changes already exists; a staff-change history is not built here.
- **Deleting staff accounts.** Only deactivate, so history keeps its link to the person.
- **Changing your own password** and **editing a staff member's name or email.** Not in the owner's list (see Q-2).
- **Per-IP blocking beyond the 5-per-minute login limit,** CAPTCHA, and account lockout after many failures.
- **Real product, order and report routes.** Only the role mechanism and test routes are built; later tasks attach their routes to the areas in the Role rights table.

## Edge cases and failure scenarios

| Scenario | Expected behavior |
| --- | --- |
| Password with leading or trailing spaces | Not trimmed; compared exactly as typed |
| Very long password (over 128 characters) | 400 `VALIDATION_ERROR` on add staff and on login (protects the hashing cost) |
| Email longer than 254 characters | 400 `VALIDATION_ERROR` |
| Two browser tabs, one logs out | The other tab's next API call returns 401, and that tab moves to `/admin/login` |
| ADMIN opens Staff page while another ADMIN changes the same member | Last change wins; the page shows the saved state after reload; the last-admin guard still holds |
| Empty database (no staff at all) | Nobody can sign in; the seed is the only way to create the first admin (documented, not changed here) |
| Server clock set wrongly | Tokens look expired or too new; out of scope, noted in Assumptions |
| `JWT_SECRET` changed | All sessions become invalid and users sign in again; no data loss |
| Login rate limit and several server processes | Limit is per process in this task (see A-4) |
| Reverse proxy hides the real client IP | The limit would count the proxy as one IP; the architect decides how the IP is read (see A-4) |
| API returns 401 on a public storefront call | Not possible: public routes are not protected |

## Assumptions

| ID | Assumption | Impact if wrong | How to confirm |
| --- | --- | --- | --- |
| A-1 | Minimum password length is 8 characters, matching the seed's own rule. Maximum is 128. No other complexity rules. | Weak passwords allowed, or staff annoyed by stricter rules | Owner answers Q-1 |
| A-2 | Session lifetime is 8 hours (one working day), no sliding renewal. After that the person signs in again. | Staff are signed out mid-shift, or sessions stay open too long on shared counter PCs | Owner answers Q-1 |
| A-3 | Sessions are stateless tokens, so logout clears the cookie in the browser but a copied old token stays usable until it expires, unless the staff member is deactivated. | A stolen token works until expiry after logout | Owner decides in Q-3 if this is acceptable |
| A-4 | Rate limit counts failed attempts, 5 per rolling minute, kept in the server's memory per process. A restart resets it. The shop runs one server process. The client IP is the one the server sees; behind a reverse proxy the architect must make sure the real client IP is used. | With several processes or a restart, the limit is weaker; with a proxy misconfigured, all users share one count | Hosting details (Next steps item 8) |
| A-5 | STAFF may use stock-in and stock-out only. Signed corrections ("adjustments") count as a manager right because they can change records without a physical movement. | STAFF cannot fix a stock-count mistake and must ask a manager | Owner answers Q-4 |
| A-6 | ADMIN is allowed in every area, including POS and payment verification. | A single admin account could do the cashier's work, weakening separation of duties | Owner answers Q-5 |
| A-7 | The existing seed admin is the first ADMIN. Staff pages use the same `User` records the seed already creates. | none | Seed is already in place |
| A-8 | The first ADMIN exists because of the seed. A deactivated staff member keeps their password, so reactivation does not need a new one. | none | n/a |
| A-9 | Login failure counts are per IP and email together (a given email from a given IP). A single IP trying many emails is not limited beyond that in this task. | One IP can test many emails at 5 attempts each per minute | Owner/architect may add an IP-wide cap later |
| A-10 | Deactivation takes effect on the next request, not at the same instant on pages already loaded. | A page already open can still show old data until its next call | n/a |
| A-11 | There is no maximum number of staff accounts. | none | n/a |

## Open questions (for the owner)

The defaults above are used until answered. None blocks development.

- **Q-1** Is an 8-hour session and an 8-character minimum password acceptable? (A-1, A-2)
- **Q-2** Without password reset by email, what should an ADMIN do when staff forget their password? Default: nothing is built now, and a small "Set new password" action for ADMIN is proposed as the next small task. Do you want it in this change?
- **Q-3** Is it acceptable that logout only clears the browser cookie and a copied cookie keeps working until it expires (A-3)? Closing this gap needs the server to remember signed-out sessions.
- **Q-4** Should STAFF be allowed to make stock adjustments (corrections after a stock count), or only stock in and stock out? (A-5)
- **Q-5** Should an ADMIN also be able to use the POS and verify payments? (A-6)
- **Q-6** Can a staff member change their own password? Default: not in this change.
