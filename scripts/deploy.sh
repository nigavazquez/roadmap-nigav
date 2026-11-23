#!/bin/bash
# Despliegue en la instancia, invocado por GitHub Actions vía SSM.
# Uso: deploy.sh <image-ref>   (ej. ghcr.io/OWNER/roadmap-it:<sha>)
# Lee docker-compose.yml y Caddyfile desde s3://<bucket>/deploy/ (subidos por el
# workflow antes de invocar este script), fija APP_IMAGE y recrea la app.
set -euo pipefail

IMAGE="${1:?usage: deploy.sh <image-ref>}"
BUCKET="CHANGE-ME-roadmap-it-backups"
APP_DIR="/opt/roadmap-it"

cd "$APP_DIR"
aws s3 cp "s3://${BUCKET}/deploy/docker-compose.yml" docker-compose.yml
aws s3 cp "s3://${BUCKET}/deploy/Caddyfile" Caddyfile

# Fijar la imagen a desplegar en el .env (persistente para restarts/reboots).
if grep -q '^APP_IMAGE=' .env; then
  sed -i "s#^APP_IMAGE=.*#APP_IMAGE=${IMAGE}#" .env
else
  echo "APP_IMAGE=${IMAGE}" >> .env
fi

# Login a ECR con el rol IAM de la instancia (token temporal, sin secretos guardados).
REGION="us-east-1"
REGISTRY="${IMAGE%%/*}"
aws ecr get-login-password --region "$REGION" | docker login --username AWS --password-stdin "$REGISTRY"

docker compose pull app
docker compose up -d
# Recargar Caddy por si cambió el Caddyfile (si no, no pasa nada).
docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile || docker compose restart caddy
# -a: borra imágenes sin usar (incl. tags viejos de ECR), no solo dangling.
# Evita que el disco se llene con cada deploy. Deja la imagen corriente + postgres + caddy.
docker image prune -af
echo "deployed ${IMAGE}"
