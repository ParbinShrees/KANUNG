# KANUNG Setup Guide (fresh Windows laptop)

This guide takes a new laptop from nothing to a running copy of the site. Follow the steps in order.

## 1. Install Node.js and Git

1. Install **Node.js LTS** from https://nodejs.org. Accept the defaults.
2. Install **Git** from https://git-scm.com.
3. Open a new terminal (PowerShell or Git Bash) and check:

   ```bash
   node -v      # should print v20 or newer
   npm -v
   git --version
   ```

4. Clone the repository:

   ```bash
   git clone https://github.com/ParbinShrees/KANUNG.git
   cd KANUNG
   ```

## 2. Install Docker Desktop and start a local MySQL

The database runs in Docker, so there is nothing to install and configure by hand. The test
suite and `npm run e2e` also use Docker, for their own throwaway MySQL, so they never touch
the `kanung` database below.

1. Install **Docker Desktop** from https://www.docker.com/products/docker-desktop/ and make sure it is running (its whale icon in the system tray).
2. Start one MySQL container that keeps its data between restarts (pick your own password in place of `pick-a-password`):

   ```powershell
   docker run -d --name kanung-mysql -e MYSQL_ROOT_PASSWORD=pick-a-password -e MYSQL_DATABASE=kanung -p 3306:3306 mysql:8
   ```

   It only needs to be created once. If you restart your computer, start it again with `docker start kanung-mysql`; `Get-Service` has nothing to do with it, Docker Desktop runs it.

## 3. (Optional) Open MySQL Workbench to view the database

Install **MySQL Workbench** from https://dev.mysql.com/downloads/workbench/, connect to `localhost:3306` with user `root` and the password from step 2. The app's migrations (step 5) create the tables inside the `kanung` schema.

## 4. Create the environment files

In both app folders, copy the example file to `.env`:

```powershell
Copy-Item kanung-backend\.env.example kanung-backend\.env
Copy-Item kanung-frontend\.env.example kanung-frontend\.env
```

Open `kanung-backend\.env` and fill in:

- `DATABASE_URL`: `mysql://root:<your root password>@localhost:3306/kanung`, using the password from step 2.
- `JWT_SECRET`: a long random string.
- `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`: the first admin account, created by the seed in step 5. The password must be at least 8 characters, and the seed refuses the `change-me` placeholder.

The other values can stay as they are until the features that use them are built. Do not commit `.env` files.

### Email through Gmail (optional)

The shop emails the admin for every sale and payment. It sends through the shop's Gmail account with a free **app password** (not the normal Gmail password). Without it, the app still works and prints each email in the server console instead.

1. Sign in to the shop's Gmail account, open **Google Account > Security**, and turn on **2-Step Verification**.
2. In **Google Account > Security**, open **App passwords**, create one named `KANUNG`, and copy the 16-letter password.
3. In `kanung-backend\.env`, set `SMTP_USER` to the Gmail address and `SMTP_PASS` to the app password (no spaces), then restart `npm run dev`.
4. In the back office, open **Email** (admins only), add the address(es) that should receive sale emails, save, and press **Send a test email**.

Keep the app password only in `.env`: never in chat, screenshots or Git. If it leaks, delete it under App passwords and create a new one.

## 5. Install and run

From the repository root:

```bash
npm install        # installs both apps and generates the database client
npm run db:push    # applies the database migrations to the kanung database
npm run seed       # fills the database with sample data and the admin account
npm run models -w kanung-backend   # optional, once: downloads the 180 MB model that removes photo backgrounds
npm run dev        # starts the API and the React app
```

Then open:

- Storefront: http://localhost:5173
- Back office: http://localhost:5173/admin
- API health: http://localhost:4000/api/health. Expected: `"database": "connected"`.

The seed creates 8 categories, 6 products with 26 size and color variants and their opening stock, the admin account from `.env`, a default theme, and the store settings.

The first time the seed admin signs in, the back office asks for a new password. After that, `SEED_ADMIN_PASSWORD` in `.env` no longer works for that account, and each `npm run seed` starts this again. Staff added on the Staff page, or given a new password by an admin, also choose their own password at their next sign-in.

After pulling new code, run `npm install` and `npm run db:push` again, with `npm run dev` stopped, in case the database schema changed. A schema change that was not yet turned into a migration needs `npx prisma migrate dev --name <short description>` (from `kanung-backend/`) instead, which both writes the migration file and applies it.

### Browser test

`npm run e2e` signs in through Chrome and walks through the main staff path: forced password change, adding staff, and the cashier's menu. It starts its own throwaway MySQL in Docker and servers on ports 4100 and 5174, so it never touches the `kanung` database and can run while `npm run dev` is running. It needs Google Chrome and Docker Desktop (running). CI runs the same test with Playwright's Chromium.

## 6. View the data in MySQL Workbench

Connect to `localhost:3306` and open the `kanung` schema. The tables are listed below as the app creates them:

- `products`, `variants`, `categories`, `productimages`: the clothing catalogue
- `stockmovements`: every stock in, out, and adjustment, with who made it
- `stockreservations`: stock held for online orders that are not paid yet
- `orders`, `orderitems`, `paymentproofs`: online and in-store orders
- `users`: staff accounts (passwords are stored as hashes only)
- `themes`, `sitesettings`: appearance and store settings

Prices are stored in paisa (Rs 999 is stored as `99900`). Each variant has three stock numbers:

- `stockQuantity`: items physically in the shop. It always equals the sum of the variant's `stockmovements`.
- `reservedQuantity`: items held for online orders that are not paid yet.
- `availableQuantity`: what customers can still buy, always `stockQuantity - reservedQuantity`.

Change stock only through the app, never by editing these numbers in Workbench, or they stop matching the movements.

To reset the database to the sample data, run `npm run seed` again. Be careful: it deletes all current data first. It refuses to run when `NODE_ENV=production`, and also refuses once the database has any real order or stock change (add `--force`, or set `SEED_FORCE=1`, only if you are sure).

## Troubleshooting

- **API says the database is disconnected:** check Docker Desktop is running and the container is up (`docker start kanung-mysql`), and that `DATABASE_URL` in `kanung-backend/.env` has the right password and port.
- **Tests or `npm run e2e` fail to find Docker:** start Docker Desktop and wait for it to say it is running, then try again.
- **Port already in use:** change `PORT` in `kanung-backend/.env`, and `VITE_API_URL` in `kanung-frontend/.env` to match.
