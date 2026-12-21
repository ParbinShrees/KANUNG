# Free trial deployment, no card needed

This puts KANUNG online for a free trial using five free services. Each one signs up with Google or GitHub, and none should ask for a card. Free terms change often, so if a sign-up page asks for a card, stop and say so.

| What | Service | Why |
| --- | --- | --- |
| Website, back office and API | **Render** (free web service) | Runs the Node app from GitHub, with free HTTPS |
| Database | **TiDB Cloud Starter** | Works like MySQL, so the app's database works as it is |
| Product photos and payment proofs | **Cloudinary** (free) | Render's free plan wipes its disk on every restart |
| Email | **Google Apps Script** in the shop's Gmail | Render's free plan blocks Gmail's normal sending ports |
| Keeping it awake | **cron-job.org** | Render's free plan sleeps after 15 minutes without visitors |

The address will be like `https://kanung.onrender.com`.

**Secrets never go in the code, in chat or in Git.** You copy them from one service's page and paste them into Render's settings yourself. Write them down somewhere private (for example a password manager) as you go.

Moving later to paid hosting with its own disk and normal email (such as cPanel with Node.js, or a VPS): leave `CLOUDINARY_URL`, `MAIL_RELAY_URL` and `MAIL_RELAY_SECRET` empty there and set `SMTP_USER` / `SMTP_PASS` instead. Nothing in the code changes. `DEPLOY.md` covers a server you control.

## 1. Database: TiDB Cloud Starter

1. Go to https://tidbcloud.com and sign up with Google.
2. Create a **Starter** (free) cluster. Region: **Singapore** (`ap-southeast-1`), close to Nepal and to Render's Singapore region.
3. Open the cluster, choose **Connect**, pick **Prisma** (or "General"), and press **Generate password**. Copy the password now; it is shown once.
4. Open **SQL Editor** and run:
   ```sql
   CREATE DATABASE kanung;
   ```
5. Build the connection string from the Connect page's host, port, user and password, with `kanung` as the database and TLS on:
   ```
   mysql://<user>:<password>@<host>:4000/kanung?sslaccept=strict
   ```
   The user looks like `3abc123def.root`. If the password has `@`, `:`, `/` or `#`, generate a new one without them. Keep this string; it is your `DATABASE_URL`.

## 2. Photos: Cloudinary

1. Go to https://cloudinary.com, choose **Sign up for free**, and sign up with Google.
2. On the dashboard (Settings > API Keys), copy the **API environment variable**. It looks like:
   ```
   cloudinary://123456789012345:AbCdEf...@your-cloud-name
   ```
   This is your `CLOUDINARY_URL`.

## 3. Email: the Apps Script in the shop's Gmail

Sign in to Google as **kanung0@gmail.com** for this whole step.

1. Go to https://script.google.com and press **New project**. Name it `KANUNG email`.
2. Delete what is in the editor, paste the whole of [`deploy/mail-relay.gs`](deploy/mail-relay.gs), and save.
3. Make the secret: on your PC run this in PowerShell and copy the result.
   ```powershell
   -join ((48..57) + (97..122) | Get-Random -Count 40 | ForEach-Object { [char]$_ })
   ```
4. In Apps Script, open **Project Settings** (gear icon), then **Script Properties** > **Add script property**: name `RELAY_SECRET`, value the secret from step 3. Save. This is also your `MAIL_RELAY_SECRET`.
5. Press **Deploy** > **New deployment**, choose type **Web app**:
   - Execute as: **Me (kanung0@gmail.com)**
   - Who has access: **Anyone**
   Press **Deploy**, then **Authorize access**, choose kanung0@gmail.com, and allow it to send email as you. (Google may say the app isn't verified: choose **Advanced** > **Go to KANUNG email**. It is your own script.)
6. Copy the **Web app URL** (it ends in `/exec`). This is your `MAIL_RELAY_URL`.

"Anyone" only means the web address can be reached; without the secret the script refuses to send. A normal Gmail account can send about 100 emails a day this way.

## 4. App: Render

1. Go to https://render.com and sign up with **GitHub** (the account that can see the KANUNG repository).
2. Press **New** > **Blueprint**, pick the `KANUNG` repository and the `main` branch. Render reads [`render.yaml`](render.yaml) and asks for the secret values:
   - `CLIENT_URL`: `https://kanung.onrender.com` (if Render gives the service a different name, change this later to the address it shows)
   - `DATABASE_URL`: from step 1
   - `CLOUDINARY_URL`: from step 2
   - `MAIL_RELAY_URL` and `MAIL_RELAY_SECRET`: from step 3
   `JWT_SECRET` is made by Render itself.
3. Press **Apply**. The first build takes a few minutes. When the log says `KANUNG API running`, open the address and then `https://<address>/api/health`; it should say `"database":"connected"`.
4. If the address is not `kanung.onrender.com`, open the service's **Environment** page, set `CLIENT_URL` to the real address, and save (Render restarts it).

## 5. First admin and sample data (from your PC, once)

Render's free plan has no command line, so the first admin is created from your PC, straight into the TiDB database. In PowerShell:

```powershell
cd C:\Users\NABRAJ\Videos\KANUNG\kanung-backend
$env:DATABASE_URL = Read-Host "TiDB connection string from step 1"
$env:SEED_ADMIN_EMAIL = Read-Host "Admin email"
$env:SEED_ADMIN_PASSWORD = Read-Host "Admin password, 8 or more characters"
npx prisma migrate deploy
npm run seed
Remove-Item Env:DATABASE_URL, Env:SEED_ADMIN_EMAIL, Env:SEED_ADMIN_PASSWORD
Clear-Host
```

The seed also adds the sample products and the default theme. Archive the sample products in **Products** once the real ones are in. It refuses to run again once real orders exist.

## 6. Keep it awake: cron-job.org

1. Go to https://cron-job.org and sign up (free).
2. **Create cronjob**: title `KANUNG`, URL `https://<address>/api/health`, every **10 minutes**. Save.

The app then never sleeps: customers don't wait for it to wake, and the 8 PM summary and the check that cancels unpaid orders run on time. Render's 750 free hours a month are just enough for one app running all month.

## 7. Check it on the live address

- [ ] `/api/health` shows `"database":"connected"`
- [ ] The shop opens; the English | नेपाली switch works
- [ ] Sign in at `/admin` with the admin from step 5; you are asked to change the password
- [ ] **Products**: add a product with a photo; the photo still shows after Render restarts (Manual Deploy > Restart service)
- [ ] A Cash on Delivery order, and a bank-transfer order with a proof screenshot
- [ ] **Payments** shows the proof screenshot; approve it
- [ ] A POS sale
- [ ] **Appearance**: store details and bank details filled in
- [ ] **Email settings**: add the address that receives sale emails, press **Send a test email**, and see it arrive from kanung0@gmail.com
- [ ] A sale email arrives for the orders above, and the 8 PM summary arrives that evening

## eSewa and Khalti (optional)

Each one shows at checkout only when its keys are set on the service's **Environment** page in Render. Type them there yourself; never put them in a file or a chat.

| Setting | Value |
| --- | --- |
| `ESEWA_PRODUCT_CODE` and `ESEWA_SECRET_KEY` | from eSewa |
| `KHALTI_SECRET_KEY` | the **secret** key from Khalti |
| `PAYMENTS_MODE` | empty for test mode, `live` for real money |

1. **Try it in test mode first.** Leave `PAYMENTS_MODE` empty. For eSewa, use the test product code, key and login on https://developer.esewa.com.np/pages/Test-credentials (the key is printed there and on their Epay page with a small difference; if eSewa says the signature is wrong, use the other one). For Khalti, make a test merchant at https://develop-admin.khalti.com/#/join/merchant; the test logins are on https://docs.khalti.com/khalti-epayment. Checkout then says "Test mode: no real money is taken." Test orders become paid orders, so do this when no customers are using the shop.
2. Place one order with each and pay. You should come back to "Paid and confirmed, being packed", and the bell should say "Online payment received".
3. **Go live.** Open merchant accounts with eSewa and Khalti, replace the test values with the live ones and set `PAYMENTS_MODE` to `live` in the same save. The mode covers both, so clear the keys of one that is not live yet. Khalti limits a new account to Rs 200 per payment until your KYC is approved.
4. If the bell says "Payment needs a check", open the order: money arrived that does not fit it (for example, after it was cancelled). Check it in your merchant account and call the customer. Refunds are made in the merchant account, not here.

## Backups (once a week, from your PC)

The free database has no backup included. With Docker Desktop running, in PowerShell:

```powershell
cd C:\Users\NABRAJ\Videos\KANUNG
mkdir backups -Force | Out-Null
$pw = Read-Host "TiDB password"
docker run --rm -e MYSQL_PWD=$pw -v "${PWD}\backups:/out" mysql:8 mysqldump -h <host> -P 4000 -u <user> --ssl-mode=REQUIRED --single-transaction --no-tablespaces --set-gtid-purged=OFF --column-statistics=0 --result-file=/out/kanung-$(Get-Date -Format yyyy-MM-dd).sql kanung
Remove-Variable pw
```

The `backups` folder is not committed to Git. Photos and proofs stay in Cloudinary.

## Updating

Push to `main` on GitHub. Render rebuilds and restarts by itself, and applies any new database changes when it starts.

## When something is wrong

- Render: the service's **Logs** page shows the app's messages, including emails printed when the relay is not set up.
- Emails not arriving: check `MAIL_RELAY_URL` ends in `/exec`, the two secrets match exactly, and in Apps Script **Executions** shows the runs. After editing the script, use **Deploy** > **Manage deployments** > edit > **New version**, or the old version keeps running.
- Photos missing after a restart: `CLOUDINARY_URL` is empty or wrong.
- Slow first page: cron-job.org has stopped; check its job history.
