# Architecture: Staff Login, Roles and Shared API Conventions

## Summary

> Downstream agents: read this section first.
- **Pattern**: the existing Express monolith API plus React SPA. No new layers: routes, then controllers, then services, then repositories (all DB access in `src/repositories/`). Dependencies are passed in through `createApp(...)`, the way `pingDatabase` is today.
- **Session**: a stateless HS256 JWT (`{ sub: userId }`, 8 h) in an `HttpOnly; SameSite=Lax; Path=/` cookie named `kanung_session` (`Secure` in production). `requireAuth` reads the `User` on **every** request, so deactivation and role changes apply on the next request.
- **Roles**: one access table `ACCESS` (area to roles) in `src/services/access.ts`. Routes use `requireRole(...ACCESS.<area>)`. `/me` and login return `areas`, so the React menu uses the server's table and never keeps its own copy.
- **Last-admin guard**: works the same on MongoDB and MySQL. Inside a transaction, one `updateMany` touches every active ADMIN and returns how many there are. This is a write on shared rows, so two demotions at the same moment conflict (Mongo `P2034`, retried) or wait on a row lock (MySQL).
- **New dependencies**: one, `jose` (backend). No cookie-parser and no express-rate-limit: a 5-line cookie reader and a small in-memory limiter. The frontend gets no new dependencies and no test runner (see Risk 5).

---

## 1. Technology research

Stack (detected, not assumed): Node 24, Express 5, TypeScript NodeNext ESM, Prisma 6.19.3 (MongoDB now, MySQL in Task 13), Zod 4, bcryptjs 3, Vitest 5 (`unit` and `db` projects), supertest. Frontend: React 19, Vite 7, React Router 7, Tailwind 4, npm. Source isolation: `.boss/` sits outside `kanung-frontend/`, so Tailwind's source scanning never sees it (nothing to do).

| Need | Candidates | Choice and reason |
| --- | --- | --- |
| Sign and verify tokens | `jsonwebtoken`, `jose`, hand-written HMAC with `node:crypto` | **`jose`** (v6). It has no dependencies, is ESM-only (fits NodeNext) and ships its own types. `jsonwebtoken` is CommonJS and needs `@types/jsonwebtoken`. Hand-written crypto is not acceptable for security code. Expired tokens throw `errors.JWTExpired`, which maps cleanly to `SESSION_EXPIRED`. |
| Read the cookie | `cookie-parser`, own reader | **Own reader** (`readCookie(req, name)`, about 5 lines, unit-tested). There is one cookie, and its value (base64url plus dots) needs no decoding. Setting and clearing use Express's built-in `res.cookie` and `res.clearCookie`. |
| Login rate limit | `express-rate-limit`, own in-memory limiter | **Own limiter** (about 30 lines). The PRD needs counts of *failures only*, a key of IP plus email, a reset on success, `Retry-After`, and `details.retryAfterSeconds` in our error format. With express-rate-limit that means custom key, skip and handler options, plus its IPv6 key helper: more configuration than code. A single process is assumed (A-4). |
| Request validation | Zod in each controller, `validate()` middleware, a library such as celebrate | **`validate({ body?, params?, query? })` middleware** on the Zod we already have. It runs before the handler, as R-11 requires. Parsed `body` replaces `req.body`. Express 5's `req.query` is a read-only getter, so parsed query and params go to `res.locals.query` and `res.locals.params`. |
| Session store | Stateless JWT, a session table in the DB | **Stateless JWT plus a user read on each request.** That read covers deactivation and role changes (R-9, R-13) without a session table. The one gap is replaying a logged-out cookie (A-3, Q-3). Closing it later means adding a `tokenVersion Int` on `User`, bumped on logout. |
| Password hashing | `bcryptjs` (in use), argon2 | **`bcryptjs`, cost 12**, the same as `prisma/seed.ts`, so the seed admin works unchanged. |

## 2. Architecture overview

```
Browser (5173) --fetch, credentials:"include"--> Express (4000)
  /api/health                 public
  /api/auth/login             public, + loginLimiter
  /api/auth/logout            public (idempotent)
  /api/auth/me                requireAuth
  /api/staff, /api/staff/:id  requireAuth + requireRole(...ACCESS.staff)
  notFound -> errorHandler (only error shape in the API)
```

- `requireAuth(config)`: reads the cookie, verifies the JWT and calls `getSessionUser(id)`. On success it sets `res.locals.user` (`{ id, name, email, role, active }`, typed by extending `Express.Locals`). Otherwise it clears the cookie and fails: `UNAUTHENTICATED` (no cookie, bad signature, wrong secret, unknown user), `SESSION_EXPIRED` (`JWTExpired`), or `ACCOUNT_DISABLED` with status 401 (inactive user).
- `requireRole(...roles)`: returns 403 `FORBIDDEN` when `res.locals.user.role` is not in the list. The message never names the roles that would be allowed.
- `ACCESS` (in `src/services/access.ts`), the PRD role table:
  `settings, staff: [ADMIN]` · `products, orders, reports, stockAdjust: [ADMIN, MANAGER]` · `stockMove: [ADMIN, MANAGER, STAFF]` · `pos, payments: [ADMIN, CASHIER]`. `areasFor(role)` returns the area names a role may use.
- `createApp({ clientUrl, pingDatabase, jwtSecret, secureCookie = false, trustProxy = false })`. It calls `app.set("trust proxy", trustProxy)` so that `req.ip` is the real client IP behind the hosting proxy (A-4). `server.ts` passes the values from `env`. Tests pass a fixed secret, so unit tests never import `env.ts`.

**Login flow**: `auth.service.login({ email, password, ip })` returns `{ user, token }` and throws `AppError` otherwise. The controller passes `req.ip` and sets the cookie, so the service never sees HTTP.
1. If `limiter.check(key)` is blocked, throw 429 `RATE_LIMITED`. The key is ``${ip}|${email}``, with the email already normalised.
2. `findUserForLogin(email)`. This is the only query that selects `passwordHash`.
3. `bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH)`. `DUMMY_HASH` is computed once, lazily, at cost 12, so an unknown email costs the same time as a known one (R-12).
4. No user, or a wrong password: call `limiter.fail(key)`, then return 401 `INVALID_CREDENTIALS`. Both cases send the same message and body.
5. Correct password but `!user.active`: return 403 `ACCOUNT_DISABLED`. This does not count as a failure.
6. Success: `limiter.reset(key)`, sign the JWT, and return `{ user, token }`. The controller then sets the cookie (`maxAge` 8 h) and responds with `user`.

**Limiter** (`src/services/login-limiter.ts`, `createLoginLimiter({ max: 5, windowMs: 60_000 })`): a `Map<key, number[]>` of failure times, keeping only those inside the window. A blocked key gets `retryAfterSeconds = ceil((oldest + windowMs - now) / 1000)`. It uses `Date.now()`, so Vitest fake timers can control it. Memory is bounded by sweeping expired keys whenever the map has more than 1000 keys (`shortcut: per-process memory; move to a DB/Redis store if the API ever runs more than one process`).

**Staff updates** (`staff.service.updateStaff(id, { role?, active? })`): everything runs in `inTransaction`.
1. Load the target. If it is missing, return 404 `NOT_FOUND`. If nothing changes, return the target as it is (idempotent).
2. If the change removes admin rights (the target is an active ADMIN and either `role !== ADMIN` or `active === false`), call `lockActiveAdmins(db)`. This is `updateMany({ where: { role: "ADMIN", active: true }, data: { updatedAt: now } })` and returns `count`. If `count <= 1`, return 409 `LAST_ADMIN`.
3. `updateUser(db, id, data)`.

`count` comes from the write statement itself, so it is current on both databases. Side effect: every admin's `updatedAt` changes on a demotion (accepted).

## 3. Directory structure (new or changed files only)

```
kanung-backend/
  prisma/schema.prisma            + User.active Boolean @default(true)
  prisma/indexes.ts               + backfill: users {active:{$exists:false}} -> {$set:{active:true}}
  src/config/env.ts               + NODE_ENV, JWT_SECRET (min 32), TRUST_PROXY
  src/app.ts                      new options, trust proxy, notFound + errorHandler
  src/lib/app-error.ts            AppError(status, code, message, details) + ErrorCode union + conventions comment
  src/middleware/error-handler.ts notFound, errorHandler (maps AppError, StockError, body-parser, ZodError, other)
  src/middleware/validate.ts      validate({ body?, params?, query? }); query/params -> res.locals
  src/middleware/auth.ts          readCookie, requireAuth(config), requireRole(...roles)
  src/services/access.ts          ACCESS, areasFor(role)
  src/services/auth.service.ts    login, signSession, verifySession, getSessionUser, SESSION_HOURS = 8
  src/services/login-limiter.ts   createLoginLimiter
  src/services/staff.service.ts   listStaff, createStaff, updateStaff
  src/repositories/transaction.ts inTransaction + Db, moved out of stock.repository.ts (its only importer, stock.service.ts, and stock.repository.ts itself now import it from here)
  src/repositories/user.repository.ts  publicUserSelect, findUserForLogin, findUserById, listUsers,
                                       createUser (P2002 -> null), updateUser, lockActiveAdmins
  src/controllers/{auth,staff}.controller.ts
  src/routes/{auth,staff}.routes.ts    Zod schemas live here, next to validate()
  src/controllers/health.controller.ts 503 now uses the error format
  .env.example                    + TRUST_PROXY=false, NODE_ENV=development
  tests/helpers/auth.ts           createStaffUser(), loginAs(app, user) -> cookie
  tests/helpers/conventions.ts    expectApiConventions(body): money keys are integers, date strings end in Z
kanung-frontend/src/
  lib/api.ts                      apiFetch<T>(), ApiError, fetchHealth handles 503 error body
  auth/AuthContext.tsx            AuthProvider, useAuth(): status, user, login, logout
  auth/RequireAuth.tsx            layout guard: loading / offline / redirect / <Outlet/>
  auth/RequireArea.tsx            shows <NoAccessPage/> when the area is not in user.areas
  auth/menu.ts                    MENU: [{ label, path, area }]
  components/AdminLayout.tsx      header (name, Logout), menu filtered by user.areas, <Outlet/>
  pages/LoginPage.tsx, StaffPage.tsx, NoAccessPage.tsx, ComingSoonPage.tsx
  App.tsx, main.tsx               routes below, <AuthProvider> around <App/>
```

Frontend routes: `/admin/login` is public (a signed-in user is redirected to `/admin`). `/admin` uses `RequireAuth` and then `AdminLayout`, with these children: index `AdminPage` (open to every signed-in role, not in the menu); `pos` (area `pos`, existing `PosPage`); `staff` (area `staff`); `stock`, `products`, `orders`, `reports`, `payments` and `appearance` (each with its area, showing `ComingSoonPage` until its task is built). The menu shows only the `MENU` entries whose area is in `user.areas`, which gives exactly the R-6 menus.

## 4. Data model

| Change | Detail |
| --- | --- |
| `User.active Boolean @default(true)` | Portable (`BOOLEAN` / `TINYINT(1)` on MySQL). New users are active. |
| Backfill | Existing Mongo documents do not have the field: queries on `active: true` would miss them, and Prisma fails to read a missing required field. `ensureIndexes` gets one more `$runCommandRaw` update (same pattern as the variants backfill). It runs with `npm run db:push` and inside `seedDatabase`. Not needed on MySQL (the column default fills it). |
| Email | Stored as trimmed lower case (the seed already lower-cases it). Normalised at the boundary by Zod `z.string().trim().toLowerCase().pipe(z.email().max(254))`, so the unique index compares the right value. |
| No new tables | No session table (stateless) and no audit table (out of scope). |

## 5. API design

Auth column: `Cookie` means `requireAuth`. `Cookie+ADMIN` means `requireAuth` plus `requireRole(...ACCESS.staff)`.

| Method | Path | Description | Auth | Request | Success | Errors |
| --- | --- | --- | --- | --- | --- | --- |
| POST | `/api/auth/login` | Sign in, set cookie | No | body `{ email: string, password: string(1..128) }` | `200 SessionUser` + `Set-Cookie` | `400` `401 INVALID_CREDENTIALS` `403 ACCOUNT_DISABLED` `429` |
| POST | `/api/auth/logout` | Clear cookie (works without a session) | No | none | `204` | none |
| GET | `/api/auth/me` | Current staff member | Cookie | none | `200 SessionUser` | `401 UNAUTHENTICATED / SESSION_EXPIRED / ACCOUNT_DISABLED` |
| GET | `/api/staff` | List all staff | Cookie+ADMIN | none | `200 { items: Staff[] }` (by `createdAt` asc) | `401` `403` |
| POST | `/api/staff` | Add staff | Cookie+ADMIN | body `{ name: string(1..100, trimmed), email, password: string(8..128), role: Role }` | `201 Staff` | `400` `401` `403` `409 EMAIL_TAKEN` |
| PATCH | `/api/staff/:id` | Change role and/or activate or deactivate | Cookie+ADMIN | params `{ id: string(min 1) }`; body `{ role?: Role, active?: boolean }`, at least one | `200 Staff` | `400` `401` `403` `404` `409 LAST_ADMIN` |
| GET | `/api/health` | Unchanged on success | No | none | `200 { status, database, time }` | `503 SERVICE_UNAVAILABLE` (details `{ database: "disconnected" }`) |

Schemas:
- `Role = "ADMIN" | "MANAGER" | "CASHIER" | "STAFF"`
- `SessionUser = { id: string, name: string, email: string, role: Role, areas: string[] }`. The token is never in a body.
- `Staff = { id: string, name: string, email: string, role: Role, active: boolean, createdAt: string /* ISO UTC "Z" */ }`. Never `passwordHash`: the repository's `publicUserSelect` leaves it out.
- Request objects use `z.object` (unknown keys are **stripped**). A `role` sent to login changes nothing.
- Malformed ids: until Task 13, the repository turns Prisma `P2023` (bad ObjectId) into "not found", so the response is 404 (`shortcut: Mongo id format; drop after Task 13`).

**Response conventions** (also written as the header comment of `src/lib/app-error.ts`):
- Success: a single resource is returned as itself; a list is `{ items: [...] }`; no envelope (health keeps its body).
- Error, the only shape: `{ "error": { "code": string, "message": string, "details": object | array | null } }`.
- Validation `details`: `[{ "field": "email", "reason": "Invalid email address" }]` (`field` is the Zod path joined with `.`).
- Money: integer paisa in every field (`price`, `cost*`, `total`, `subtotal`, `discount`, `amount`, `value`). Times: `Date` values serialised by `JSON.stringify`, which gives ISO 8601 UTC with `Z`. The browser formats them for local display.

**Error codes**:

| Code | Meaning | HTTP |
| --- | --- | --- |
| `VALIDATION_ERROR` | Bad body, params or query, malformed JSON, body too large | 400 |
| `INVALID_QUANTITY` | StockError | 400 |
| `INVALID_CREDENTIALS` | Unknown email or wrong password (same body for both) | 401 |
| `UNAUTHENTICATED` | No cookie, bad or foreign-signed token, user deleted | 401 |
| `SESSION_EXPIRED` | JWT past `exp` (cookie cleared) | 401 |
| `ACCOUNT_DISABLED` | 403 at login (correct password); 401 on an existing session (cookie cleared) | 403 / 401 |
| `FORBIDDEN` | Role not allowed for the area | 403 |
| `NOT_FOUND` | Unknown route or unknown id | 404 |
| `VARIANT_NOT_FOUND` | StockError | 404 |
| `EMAIL_TAKEN` | Email already exists (checked first, and unique-index `P2002` as backup) | 409 |
| `LAST_ADMIN` | Would leave zero active ADMINs | 409 |
| `INSUFFICIENT_STOCK` | StockError; `details` carries `available` | 409 |
| `NO_ACTIVE_RESERVATION` | StockError | 409 |
| `RATE_LIMITED` | Login limit reached; `Retry-After` header and `details.retryAfterSeconds` | 429 |
| `INTERNAL_ERROR` | Anything else; generic message, `details: null`, logged with `console.error` only | 500 |
| `SERVICE_UNAVAILABLE` | Health check: database unreachable | 503 |

The `errorHandler` checks in this order: `AppError`, then `StockError` (status from a `Record<StockErrorCode, number>`, `details` passed through), then body-parser errors (`err.type` set and `status < 500`, which become `VALIDATION_ERROR`), then `ZodError`, then 500.

## 6. Security

- Cookie: `httpOnly: true, sameSite: "lax", path: "/", maxAge: 8 h, secure: secureCookie`. `secureCookie` is `NODE_ENV === "production"`. Clearing uses the same options. On localhost, ports 5173 and 4000 are the same site, so Lax sends the cookie. CORS stays `origin: CLIENT_URL, credentials: true`.
- No GET route changes data, so Lax is enough against CSRF. A test checks this.
- `JWT_SECRET`: at least 32 characters. In production, `env.ts` also refuses the `.env.example` placeholder. Changing the secret signs everyone out (no data lost).
- JWT verification allows only `algorithms: ["HS256"]`. The payload holds just `sub`; role and active status always come from the DB.
- Passwords: 8 to 128 characters, not trimmed, bcrypt cost 12. bcrypt reads only the first 72 bytes (accepted, Risk 4).
- No account enumeration (dummy hash, same body). Failures are limited to 5 per minute per IP and email. `trust proxy` makes sure the IP is the client's.
- The frontend keeps no token: it holds only `SessionUser` in React state and never uses `localStorage` or `sessionStorage`.

## 7. Infrastructure

New env variables: `JWT_SECRET` (already in `.env.example`), `NODE_ENV` (`development` | `test` | `production`, default `development`), `TRUST_PROXY` (default `false`; on the hosting set it to `1`, or to whatever its proxy setup needs, recorded at deploy time, Next steps item 8). After pulling, run `npm run db:push` once so existing users get `active: true`. CI needs no change (tests pass their own secret).

## 8. Technical risks

| # | Risk | Trigger | Response |
| --- | --- | --- | --- |
| 1 | Write skew lets both admins be demoted | Two demotions commit at once | `lockActiveAdmins` writes every active admin's row. Mongo aborts one transaction (`P2034`, retried by `inTransaction`, then `LAST_ADMIN`). MySQL row locks serialise them. A concurrency test is required. On MySQL, affected rows can leave out rows whose value did not change, so in Task 13 `lockActiveAdmins` must write a value that always changes (for example, increment a counter column) or count with `SELECT ... FOR UPDATE`. |
| 2 | Limiter is weak with several processes or after a restart | Hosting runs a cluster | A-4 accepts this. Move the store to the DB then. |
| 3 | Everyone shares one rate-limit count | Proxy in front and `TRUST_PROXY` not set | Set `TRUST_PROXY` at deploy. QA checks `req.ip` behind the proxy. |
| 4 | Characters after 72 bytes are ignored by bcrypt | Very long passphrases | Accepted. The 128-character limit caps the hashing cost. |
| 5 | No automated frontend tests | R-6 browser behaviour breaks later | The QA stage checks R-6 in a real browser. The Playwright smoke test (Next steps item 7) covers login and logout next. A frontend test runner is not added for 3 pages. |
| 6 | Cookie not sent in production | API and site on different registrable domains | Host both on the same site (same domain or a subdomain). Otherwise `SameSite=None; Secure` plus CSRF tokens would be needed, a design change. |
| 7 | Old cookie replayed after logout | Cookie copied before logout | A-3 / Q-3. Fix with `User.tokenVersion` if the owner asks. |

## 9. Implementation tasks (in order; test first, each a commit)

1. **Error format and validation.** `AppError`, `errorHandler`, `notFound`, `validate`, the StockError mapping, the health 503 body, and the frontend `fetchHealth` reading 503. Tests (`tests/errors.test.ts`, unit): each StockError code gives its status and code; an unknown route returns 404 `NOT_FOUND`; malformed JSON returns 400; a thrown `Error("db secret")` returns 500 with no leak; `validate` returns 400 with field details and does not call the handler. Update `health.test.ts` (503 shape, 404 shape).
2. **User model and repository.** `active` field, backfill in `ensureIndexes`, move `inTransaction` to `transaction.ts`, `user.repository.ts`. Tests (`users.db.test.ts`): a user document inserted without `active` reads as active after `ensureIndexes`; `publicUserSelect` never returns `passwordHash`; `createUser` with a duplicate email returns null.
3. **Auth.** `env.ts` fields, `npm i jose`, `auth.service`, `login-limiter`, `requireAuth`, `requireRole`, `access.ts`, auth routes, `createApp` options. Tests: `login-limiter.test.ts` (unit, fake timers: 5 failures then blocked, per key, reset after 60 s, reset on success, `retryAfterSeconds`); `auth.db.test.ts` (every R-1, R-2, R-3, R-4, R-12, R-13 and R-14 scenario: equal bodies for unknown email and wrong password, compare runs for unknown email via `vi.spyOn(bcrypt, "compare")`, expired token signed with a past `exp` returns `SESSION_EXPIRED`, foreign secret, tampered payload, deleted user, cookie attributes in dev and production, no token in the body, `role` sent to login is ignored, seed admin signs in); `roles.db.test.ts` (a test-only Express app with `requireAuth` plus `requireRole(...ACCESS[area])` for each area, testing every role allowed and refused per R-5, a 403 message that names no roles, and a role change that applies on the next request).
4. **Staff API.** `staff.service`, `staff.controller`, `staff.routes`. Tests (`staff.db.test.ts`): R-7 to R-10 scenarios; 409 `EMAIL_TAKEN` with different letter case; deactivation makes the old cookie get 401 `ACCOUNT_DISABLED`; last-admin demotion and deactivation (a deactivated admin does not count); **concurrent** `Promise.all` demotion of two admins leaves exactly one active admin and one `LAST_ADMIN` response; `expectApiConventions` on the list and create responses; GET routes leave users unchanged (snapshot `findMany` before and after calling every GET route).
5. **Frontend auth shell.** `apiFetch` (credentials include, `ApiError`, network failure becomes `NETWORK_ERROR`, a 401 outside login and `me` calls the `AuthProvider` sign-out handler with "Please sign in again"), `AuthProvider`, `RequireAuth`, `RequireArea`, `AdminLayout`, `menu.ts`, `LoginPage` (client check of empty fields, rate-limit countdown that disables the button, password cleared on error, return to the first requested page via `location.state.from`), `NoAccessPage`, `ComingSoonPage`, routes. Check: typecheck, lint, then run the app and walk through R-6 for each role.
6. **Staff page.** List table (name, email, role, status, created date shown in local time), add form (field errors from `details`, `EMAIL_TAKEN` shown next to the email field), role select and activate/deactivate button through `PATCH`, and `LAST_ADMIN` showing "At least one active administrator is required" while the control goes back to its old value. Plain Tailwind.
7. **`/unslop` on LoginPage and StaffPage** (working rule), then run the app and update the progress log.
