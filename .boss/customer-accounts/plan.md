# Customer accounts on the shop (Next step 8)

Short plan, written inline (no Boss pipeline, per the working rules).

## What the customer gets
- **Sign up** (name, email, phone, password 8–128) and **sign in** on the shop, from an "Account" link in the shop header. Separate from staff sign-in.
- **My account** page: their orders (number, date, total, status, link to the existing order page), and a **saved address** (name, phone, address, city) they can edit.
- **Checkout**: when signed in, the form starts filled with the saved address, and the order is linked to the account. Guest checkout stays exactly as it is.
- **Forgot password**: same as staff (one-time link, 1 hour, same answer for every email), sent through the Gmail setup.
- **Sign out**.

## Design
- **New `Customer` table**, not the staff `User` table: id, name, email (unique), phone, passwordHash, address, city, sessionVersion, createdAt. Staff roles and customers never mix, so a customer can never reach a back-office route.
- **Order gets `customerId`** (nullable, indexed). Guest orders keep it empty.
- **Own cookie** `kanung_customer`, signed with the same secret but a different audience (`customer`). A staff token cannot pass as a customer and the other way round. Same cookie options as staff (HttpOnly, SameSite=Lax), 30 days.
- **Routes** under `/api/account`: `POST signup`, `POST login` (existing login limiter), `POST logout`, `GET me`, `PUT address`, `GET orders`, `POST forgot-password`, `POST reset-password`.
- `POST /api/shop/orders` reads the customer cookie when present and sets `customerId`. A bad or missing cookie just means a guest order, never an error.
- Reuse: password rule (`newPasswordSchema`), bcrypt, the login limiter, the mailer and email layout, `emailSchema`.

## Frontend
- `CustomerAuth` context (like the staff one, separate).
- Pages: `/account/sign-in`, `/account/sign-up`, `/account` (orders + address), `/account/forgot-password`, `/account/reset-password`.
- Shop header: "Sign in" or "Account".
- Checkout fills from the saved address.

## Tests (essentials)
- Sign up, then sign in, `me`, and sign out; a duplicate email is refused; a wrong password gets 401.
- An order placed while signed in shows in "my orders"; a guest order doesn't; another customer can't see it.
- A staff cookie can't act as a customer, and a customer cookie can't reach `/api/orders`.
- Forgot password: the link works once.

## Skipped (Later)
- Linking past guest orders to a new account by phone or email.
- Email verification on sign-up.
- Social sign-in.
- Several saved addresses.

## Risks
- **Account guessing:** sign-up must not reveal which emails already have accounts beyond what it has to. It says "An account with this email already exists. Sign in or reset your password". That's the usual shop trade-off, and the sign-up limiter slows guessing.
- **Wrong customer on an order:** the order must never take `customerId` from the request body, only from the cookie.
