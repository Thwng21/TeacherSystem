#!/usr/bin/env sh
# Sao lưu database TeacherOS bằng pg_dump (định dạng custom, nén).
#   DATABASE_URL=postgresql://... ./infrastructure/scripts/backup.sh [thư-mục-đích]
# Khôi phục: pg_restore --clean --if-exists --no-owner -d "$DATABASE_URL" <file.dump>
# Giữ lại 14 bản mới nhất. Nên chạy hằng ngày (cron / Task Scheduler) và chép bản sao ra ngoài máy chủ.
set -eu

: "${DATABASE_URL:?Cần đặt DATABASE_URL}"
DEST="${1:-./backups}"
KEEP="${KEEP:-14}"
mkdir -p "$DEST"

# pg_dump không hiểu tham số ?schema= của Prisma
URL="${DATABASE_URL%%\?*}"
FILE="$DEST/teacheros-$(date +%Y%m%d-%H%M%S).dump"

pg_dump --format=custom --no-owner --no-privileges --file="$FILE" "$URL"
echo "Đã sao lưu: $FILE"

ls -1t "$DEST"/teacheros-*.dump 2>/dev/null | tail -n +"$((KEEP + 1))" | while read -r old; do
  rm -f -- "$old"
  echo "Đã xóa bản cũ: $old"
done
