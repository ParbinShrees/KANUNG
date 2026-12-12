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

## 2. Install MongoDB Community Server and check the service

Compass is only the viewer. The database server must be installed and running too.

1. Install **MongoDB Community Server** from https://www.mongodb.com/try/download/community. Choose the Windows MSI and tick **Install MongoDB as a Service**.
2. Check that the service is running. In PowerShell:

   ```powershell
   Get-Service MongoDB
   ```

   The status should be `Running`. If it is `Stopped`, start it with `Start-Service MongoDB` (run PowerShell as administrator if needed).

## 3. Open MongoDB Compass and create the database

1. Open **MongoDB Compass** (install it from the same download page if it is missing).
2. Connect to `mongodb://localhost:27017`.
3. Create the database: click **Create database**, name it `kanung`, and name the first collection `products`. The app creates the other collections when it first writes to them.

## 4. Enable the single-node replica set

Stock updates use database transactions (Task 3), which need MongoDB to run as a replica set. Do this once.

1. Open `C:\Program Files\MongoDB\Server\8.3\bin\mongod.cfg` **as administrator** (the version folder may differ). Find the commented line `#replication:` and change it to:

   ```yaml
   replication:
     replSetName: rs0
   ```

   Keep the indentation exactly as shown, with spaces and no tabs.

2. Restart the service: `Restart-Service MongoDB` (PowerShell as administrator).
3. In **Compass**, open the **Mongosh** panel at the bottom and run once:

   ```javascript
   rs.initiate()
   ```

   It should answer `{ ok: 1 }`. The prompt then changes to `rs0 [direct: primary]`.
4. Reconnect Compass with `mongodb://localhost:27017/?directConnection=true`. The app uses:

   ```
   mongodb://localhost:27017/kanung?replicaSet=rs0
   ```

   This is set in `kanung-backend/.env` in step 5. Until this step is done, use the plain URL `mongodb://localhost:27017/kanung` (the current default).

## 5. Create the environment files

In both app folders, copy the example file to `.env`:

```powershell
Copy-Item kanung-backend\.env.example kanung-backend\.env
Copy-Item kanung-frontend\.env.example kanung-frontend\.env
```

Open `kanung-backend\.env` and fill in:

- `DATABASE_URL`: `mongodb://localhost:27017/kanung?replicaSet=rs0` once step 4 is done.
- `JWT_SECRET`: a long random string.
- `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`: the first admin account, created by the seed in step 6. The password must be at least 8 characters, and the seed refuses the `change-me` placeholder.

The other values can stay as they are until the features that use them are built. Do not commit `.env` files.

## 6. Install and run

From the repository root:

```bash
npm install        # installs both apps and generates the database client
npm run db:push    # creates the collections and indexes in the kanung database
npm run seed       # fills the database with sample data and the admin account
npm run dev        # starts the API and the React app
```

`db:push` and `seed` need the replica set from step 4. Without it the seed stops with "Prisma needs to perform transactions, which requires your MongoDB server to be run as a replica set".

Then open:

- Storefront: http://localhost:5173
- Back office: http://localhost:5173/admin
- API health: http://localhost:4000/api/health. Expected: `"database": "connected"`.

The seed creates 8 categories, 6 products with 26 size and color variants and their opening stock, the admin account from `.env`, a default theme, and the store settings.

The first time the seed admin signs in, the back office asks for a new password. After that, `SEED_ADMIN_PASSWORD` in `.env` no longer works for that account, and each `npm run seed` starts this again. Staff added on the Staff page, or given a new password by an admin, also choose their own password at their next sign-in.

After pulling new code, run `npm install` and `npm run db:push` again, with `npm run dev` stopped, in case the database fields changed.

### Browser test

`npm run e2e` signs in through Chrome and walks through the main staff path: forced password change, adding staff, and the cashier's menu. It starts its own throwaway database and servers on ports 4100 and 5174, so it never touches the `kanung` database and can run while `npm run dev` is running. It needs Google Chrome installed. CI runs the same test with Playwright's Chromium.

## 7. View the data in Compass

Open Compass, connect, and select the `kanung` database. The collections are listed below as the app creates them:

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

Change stock only through the app, never by editing these numbers in Compass, or they stop matching the movements.

To reset the database to the sample data, run `npm run seed` again. Be careful: it deletes all current data first. It refuses to run when `NODE_ENV=production`.

## Troubleshooting

- **API says the database is disconnected:** check the MongoDB service is `Running` (step 2) and that `DATABASE_URL` in `kanung-backend/.env` matches step 4.
- **Error about replica set or transactions:** finish step 4 and reconnect with `?replicaSet=rs0`.
- **Port already in use:** change `PORT` in `kanung-backend/.env`, and `VITE_API_URL` in `kanung-frontend/.env` to match.
