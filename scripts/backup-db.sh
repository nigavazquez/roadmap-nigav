#!/bin/bash
set -euo pipefail
BUCKET="CHANGE-ME-roadmap-it-backups"
TS="$(date -u +%Y%m%dT%H%M%SZ)"
cd /opt/roadmap-it
TMP="$(mktemp)"
trap 'rm -f "$TMP"' EXIT
docker compose exec -T postgres pg_dump -U postgres -d roadmap -Fc > "$TMP"
if [ "$(stat -c%s "$TMP")" -lt 1000 ]; then
  echo "ERROR: dump demasiado chico ($(stat -c%s "$TMP") bytes), abortando" >&2
  exit 1
fi
aws s3 cp "$TMP" "s3://${BUCKET}/roadmap-${TS}.dump"
echo "backup ok: s3://${BUCKET}/roadmap-${TS}.dump"
