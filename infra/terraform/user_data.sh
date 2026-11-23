#!/bin/bash
set -euxo pipefail

# --- swap 2GB (t3.micro tiene 1GB de RAM) ---
if [ ! -f /swapfile ]; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

# --- Docker + Compose plugin ---
apt-get update -y
apt-get install -y ca-certificates curl gnupg unzip
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
chmod a+r /etc/apt/keyrings/docker.gpg
echo "deb [arch=amd64 signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo $VERSION_CODENAME) stable" > /etc/apt/sources.list.d/docker.list
apt-get update -y
apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
systemctl enable --now docker
usermod -aG docker ubuntu

# --- AWS CLI v2 (para backups) ---
curl -fsSL "https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip" -o /tmp/awscli.zip
unzip -q /tmp/awscli.zip -d /tmp
/tmp/aws/install || /tmp/aws/install --update

# --- EBS de datos: resolver device (Nitro), esperar, formatear si hace falta, montar y verificar ---
# Preferir el symlink estable by-id; fallback a nvme1n1.
DEV=""
for i in $(seq 1 30); do
  for cand in /dev/disk/by-id/nvme-Amazon_Elastic_Block_Store_* /dev/nvme1n1; do
    if [ -b "$cand" ]; then DEV=$(readlink -f "$cand"); break; fi
  done
  [ -n "$DEV" ] && break
  sleep 2
done
if [ -z "$DEV" ]; then echo "ERROR: no se encontró el volumen de datos EBS" >&2; exit 1; fi
if ! blkid "$DEV"; then
  mkfs -t ext4 "$DEV"
fi
mkdir -p /mnt/data
grep -q "/mnt/data" /etc/fstab || echo "$DEV /mnt/data ext4 defaults,nofail 0 2" >> /etc/fstab
mount -a
mountpoint -q /mnt/data || { echo "ERROR: /mnt/data no está montado; abortando para no usar el disco root" >&2; exit 1; }
mkdir -p /mnt/data/pgdata

# --- carpeta de la app ---
mkdir -p /opt/roadmap-it
chown -R ubuntu:ubuntu /opt/roadmap-it

# --- backup nightly (03:00 UTC) ---
cat > /usr/local/bin/backup-db.sh <<'EOF'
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
EOF
chmod +x /usr/local/bin/backup-db.sh
echo "0 3 * * * root /usr/local/bin/backup-db.sh >> /var/log/backup-db.log 2>&1" > /etc/cron.d/roadmap-backup

# --- deploy.sh (invocado por GitHub Actions vía SSM) ---
cat > /usr/local/bin/deploy.sh <<'EOF'
#!/bin/bash
set -euo pipefail
IMAGE="${1:?usage: deploy.sh <image-ref>}"
BUCKET="CHANGE-ME-roadmap-it-backups"
cd /opt/roadmap-it
aws s3 cp "s3://${BUCKET}/deploy/docker-compose.yml" docker-compose.yml
aws s3 cp "s3://${BUCKET}/deploy/Caddyfile" Caddyfile
if grep -q '^APP_IMAGE=' .env; then
  sed -i "s#^APP_IMAGE=.*#APP_IMAGE=${IMAGE}#" .env
else
  echo "APP_IMAGE=${IMAGE}" >> .env
fi
REGION="us-east-1"
REGISTRY="${IMAGE%%/*}"
aws ecr get-login-password --region "$REGION" | docker login --username AWS --password-stdin "$REGISTRY"
docker compose pull app
docker compose up -d
docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile || docker compose restart caddy
docker image prune -af
echo "deployed ${IMAGE}"
EOF
chmod +x /usr/local/bin/deploy.sh
