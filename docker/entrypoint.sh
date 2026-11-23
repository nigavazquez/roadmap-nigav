#!/bin/sh
set -e

echo "==> prisma migrate deploy"
npx prisma migrate deploy

echo "==> next start"
exec npm run start
