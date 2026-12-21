# Deploying KANUNG (free trial on Oracle Cloud)

This puts the whole shop on one free Oracle Cloud "Always Free" machine: the website, the back office, the API, the MySQL database, uploaded photos and payment proofs. It runs all the time, so the 8 PM summary email and the order-expiry check keep working, and Gmail can send from it.

The address used below is `kanung.duckdns.org`. Use the one you created (step 2) everywhere it appears.

**Secrets never go in the code, in this file, in chat or in Git.** You type them on the server only: the database password, `JWT_SECRET`, the Gmail app password and the admin password.

## What you need first

- An Oracle Cloud account (step 1) and a DuckDNS address (step 2). Make these yourself.
- The shop's Gmail address and its app password (see `SETUP_GUIDE.md`, "Email through Gmail").
- On Windows, a terminal with `ssh` (PowerShell has it).

## 1. Create the Oracle Cloud account

1. Go to https://www.oracle.com/cloud/free/ and choose **Start for free**.
2. Pick the home region closest to Nepal: **India West (Mumbai)** or **Singapore**. It can't be changed later, and free machines only run in the home region.
3. Oracle asks for a card to check your identity. Always Free resources are not charged; don't upgrade or pick paid shapes.

## 2. Create the DuckDNS address

1. Go to https://www.duckdns.org and sign in (Google or GitHub).
2. Add a subdomain, for example `kanung` (gives `kanung.duckdns.org`). Leave the IP for now; you set it in step 3.

## 3. Create the machine

In the Oracle console: **Compute > Instances > Create instance**.

1. **Image:** Canonical Ubuntu 24.04.
2. **Shape:** Ampere `VM.Standard.A1.Flex` with 2 OCPUs and 12 GB memory (Always Free). If it says "out of capacity", try again later or pick `VM.Standard.E2.1.Micro` (also Always Free, 1 GB memory; step 4 adds swap so it can build).
3. **Networking:** keep the new virtual cloud network, with a public IPv4 address.
4. **SSH keys:** choose **Generate a key pair for me** and download the private key. Keep it safe; it's the only way in.
5. **Boot volume:** 50 GB is plenty (up to 200 GB is free).
6. Create it, then copy its **public IP address**.

Open the web ports: on the instance page open the **subnet**, then its **security list**, and **Add ingress rules** for source `0.0.0.0/0`, TCP, destination ports `80` and `443`.

Point the address at the machine: on DuckDNS, put the public IP in the `kanung` row and press **update ip**.

## 4. Connect and prepare the machine

From PowerShell on your PC (use your key file and IP):

```powershell
ssh -i C:\path\to\ssh-key.key ubuntu@<public-ip>
```

Then, on the server:

```bash
sudo apt update && sudo apt -y upgrade
sudo timedatectl set-timezone Asia/Kathmandu

# Ubuntu on Oracle blocks web ports in its own firewall as well; open 80 and 443.
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save

# 2 GB of swap, so building works on a small machine.
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

## 5. Install Node.js, MySQL, Caddy and pm2

```bash
# Node.js 24 LTS
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt -y install nodejs git

# MySQL 8, listening on this machine only (not open to the internet)
sudo apt -y install mysql-server
sudo systemctl enable --now mysql

# Caddy (HTTPS)
sudo apt -y install debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt update && sudo apt -y install caddy

# pm2 keeps the app running
sudo npm install -g pm2
```

Create the database and its user. Choose a strong password and type it where it says `<db-password>`; you need it again in step 6.

```bash
sudo mysql -e "CREATE DATABASE kanung CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
sudo mysql -e "CREATE USER 'kanung'@'localhost' IDENTIFIED BY '<db-password>';"
sudo mysql -e "GRANT ALL PRIVILEGES ON kanung.* TO 'kanung'@'localhost'; FLUSH PRIVILEGES;"
```

Folders for photos and payment proofs, outside the app folder so updates never touch them:

```bash
sudo mkdir -p /var/lib/kanung/uploads /var/lib/kanung/payment-proofs
sudo chown -R ubuntu:ubuntu /var/lib/kanung
```

## 6. Get the app and its settings

```bash
cd ~ && git clone https://github.com/ParbinShrees/KANUNG.git kanung && cd kanung
cp kanung-backend/.env.example kanung-backend/.env
chmod 600 kanung-backend/.env
openssl rand -hex 32   # copy this: it is your JWT_SECRET
nano kanung-backend/.env
```

In `nano`, set these lines (keep the others as they are), then save with Ctrl+O, Enter, Ctrl+X:

```
NODE_ENV=production
PORT=4000
DATABASE_URL="mysql://kanung:<db-password>@localhost:3306/kanung"
CLIENT_URL=https://kanung.duckdns.org
JWT_SECRET=<the value from openssl>
TRUST_PROXY=1
UPLOAD_DIR=/var/lib/kanung/uploads
PROOF_DIR=/var/lib/kanung/payment-proofs
WEB_DIR=../kanung-frontend/dist
SMTP_USER=<the shop's Gmail address>
SMTP_PASS=<the Gmail app password, no spaces>
# Optional: eSewa and Khalti, see "eSewa and Khalti" in DEPLOY-FREE.md
# PAYMENTS_MODE, ESEWA_PRODUCT_CODE, ESEWA_SECRET_KEY, KHALTI_SECRET_KEY
SEED_ADMIN_EMAIL=
SEED_ADMIN_PASSWORD=
```

If the database password has `@`, `:`, `/` or `#` in it, write it URL-encoded in `DATABASE_URL` (for example `@` becomes `%40`), or pick one without them.

HTTPS: put the address in Caddy's settings and start it.

```bash
sudo cp deploy/Caddyfile /etc/caddy/Caddyfile
sudo nano /etc/caddy/Caddyfile   # only if your address is not kanung.duckdns.org: change it on the first line
sudo systemctl reload caddy
```

## 7. Build, set up the database and start

```bash
cd ~/kanung
npm ci
npm run build
npm run db:push
npm run models -w kanung-backend   # once: the 180 MB model that removes product photo backgrounds (needs about 1 GB of memory)
```

Create the first admin once. The password is typed at the prompt, so it is not saved in the shell history or in `.env`:

```bash
read -p "Admin email: " SEED_ADMIN_EMAIL; read -s -p "Admin password (8+ characters): " SEED_ADMIN_PASSWORD; echo
SEED_ADMIN_EMAIL="$SEED_ADMIN_EMAIL" SEED_ADMIN_PASSWORD="$SEED_ADMIN_PASSWORD" npm run seed
unset SEED_ADMIN_PASSWORD
```

The seed also adds the sample products and the default theme. Archive the sample products in **Products** once the real ones are in. It refuses to run again once real orders exist.

Start the app and make it come back after a reboot:

```bash
pm2 start deploy/ecosystem.config.cjs
pm2 save
pm2 startup systemd -u ubuntu --hp /home/ubuntu   # then run the one command it prints
```

Open https://kanung.duckdns.org. The first visit can take a few seconds while Caddy gets the certificate.

## 8. Check it on the live address

- [ ] https://kanung.duckdns.org/api/health shows `"database":"connected"`
- [ ] The shop opens; a product page shows photos and sizes
- [ ] A Cash on Delivery order and a bank-transfer order with a proof screenshot
- [ ] Sign in at /admin with the admin from step 7; you are asked to change the password
- [ ] Payments shows the proof; approve it
- [ ] A POS sale
- [ ] Appearance: store details and **bank details** filled in
- [ ] Email settings: add the address that receives sale emails, press **Send a test email**, and see it arrive
- [ ] A sale email arrives for the orders above, and the 8 PM summary arrives that evening
- [ ] The English | नेपाली switch works

## 9. Nightly backups

Give the backup script a database login that only root can read:

```bash
sudo tee /root/.my.cnf > /dev/null <<'EOF'
[client]
user=kanung
password=<db-password>
EOF
sudo chmod 600 /root/.my.cnf
sudo install -m 700 ~/kanung/deploy/backup.sh /usr/local/bin/kanung-backup
sudo /usr/local/bin/kanung-backup && sudo ls -l /var/backups/kanung
echo '30 2 * * * root /usr/local/bin/kanung-backup' | sudo tee /etc/cron.d/kanung-backup
```

Every night at 2:30 AM Nepal time it saves the database (7 days kept), and on Sundays the photos and payment proofs (4 weeks kept), in `/var/backups/kanung`. These copies are on the same machine; now and then copy them to your PC:

```powershell
scp -i C:\path\to\ssh-key.key -r ubuntu@<public-ip>:/var/backups/kanung .
```

(Run `sudo chmod -R a+r /var/backups/kanung` on the server first, or copy them to the `ubuntu` home folder.)

To restore a database copy: `gunzip -c db-YYYY-MM-DD.sql.gz | sudo mysql kanung`.

## 10. Updating to a new version

```bash
cd ~/kanung
git pull
npm ci
npm run build
npm run db:push
pm2 restart kanung
```

## When something is wrong

- `pm2 logs kanung` shows the app's messages, including emails printed when Gmail is not set up.
- `pm2 status` shows whether it is running.
- `sudo systemctl status caddy` and `sudo journalctl -u caddy -n 50` for HTTPS problems (usually the DuckDNS IP is wrong, or port 80/443 is closed in step 3 or step 4).
- Oracle may reclaim an Always Free machine that stays almost idle for 7 days. Upgrading the account to Pay-As-You-Go stops that and still costs nothing within the free limits.
