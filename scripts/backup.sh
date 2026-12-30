#!/usr/bin/env bash
# Daily DB backup. Add to crontab on the VM:
#   0 3 * * * /opt/shuang-script-studio/scripts/backup.sh >> /var/log/shuang-backup.log 2>&1
set -euo pipefail
cd "$(dirname "$0")/.."

KEEP_DAYS=14
STAMP=$(date +%Y%m%d-%H%M%S)
mkdir -p backups

docker compose -f docker-compose.prod.yml exec -T db \
  pg_dump -U shuang -d shuang --format=custom -f "/backups/shuang-$STAMP.dump"

find backups -name 'shuang-*.dump' -mtime +"$KEEP_DAYS" -delete
echo "$(date) backup ok: backups/shuang-$STAMP.dump"

# Optional: copy off the VM (VM disk loss = data loss otherwise)
# gsutil cp "backups/shuang-$STAMP.dump" gs://YOUR_BUCKET/shuang/
