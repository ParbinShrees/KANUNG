#!/usr/bin/env bash
# Nightly backup of the KANUNG database, plus a weekly copy of photos and payment proofs (DEPLOY.md, step 9).
# Keeps 7 daily database copies and 4 weekly file copies in /var/backups/kanung.
# The database login comes from /root/.my.cnf (readable by root only), never from this file.
set -euo pipefail

BACKUP_DIR=/var/backups/kanung
DATA_DIR=/var/lib/kanung
STAMP=$(date +%F)

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

mysqldump --single-transaction --routines --no-tablespaces kanung | gzip > "$BACKUP_DIR/db-$STAMP.sql.gz"

# Sundays: photos and payment proofs.
if [ "$(date +%u)" = "7" ]; then
  tar -czf "$BACKUP_DIR/files-$STAMP.tar.gz" -C "$DATA_DIR" uploads payment-proofs
fi

find "$BACKUP_DIR" -name 'db-*.sql.gz' -mtime +7 -delete
find "$BACKUP_DIR" -name 'files-*.tar.gz' -mtime +28 -delete
