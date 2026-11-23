# Runbook — Deploy en AWS EC2 (migración desde Vercel)

Operación del deploy de `roadmap-it` en AWS: aprovisionamiento con Terraform, deploy por
GitHub Actions, backups y cutover de DNS.


**Arquitectura:** una EC2 `t3.micro` (us-east-1) corre Docker Compose con Caddy (HTTPS auto),
la app Next.js (que corre `prisma migrate deploy` al arrancar) y Postgres (volumen EBS dedicado,
encriptado). Backups nightly a S3. DNS `roadmap.example.com` en Route 53.

> **Estado:** todo el código/config está en el repo, revisado y endurecido. Los pasos de abajo
> son la ejecución **en vivo** — requieren `aws login` con permisos y acceso a producción.
> Ejecutarlos en orden. Los pasos que tocan datos/DNS de prod conviene hacerlos en una ventana
> de mantenimiento.

---

## Pre-requisitos

- AWS CLI autenticado con permisos para EC2, EIP, S3, IAM, Route 53: `aws sts get-caller-identity`.
- Terraform ≥ 1.10 (probado con 1.15).
- Un par de claves SSH (`ssh-keygen -t ed25519`). La pública va a Terraform; la privada, a GitHub Secrets.
- Acceso a la zona `example.com` en Route 53 (para el cutover).
- Credenciales de la DB de Supabase (para migrar los datos).

---

## 1. Bootstrap del backend S3 de Terraform (una sola vez)

El bucket del state debe existir antes del primer `terraform init`.

```bash
aws s3api create-bucket --bucket CHANGE-ME-tfstate --region us-east-1
aws s3api put-bucket-versioning --bucket CHANGE-ME-tfstate \
  --versioning-configuration Status=Enabled
aws s3api put-bucket-encryption --bucket CHANGE-ME-tfstate \
  --server-side-encryption-configuration '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'
aws s3api put-public-access-block --bucket CHANGE-ME-tfstate \
  --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
```

(Si ya existe, `create-bucket` devuelve `BucketAlreadyOwnedByYou` — ignorar.)

---

## 2. Aprovisionar la infra (sin tocar DNS todavía)

```bash
cd infra/terraform
cp terraform.tfvars.example terraform.tfvars
# Editar terraform.tfvars:
#   ssh_public_key   = "$(cat ~/.ssh/id_ed25519.pub)"
#   ssh_ingress_cidr = "<tu-IP-o-VPN>/32"
#   (dejar dns_cutover en false)

terraform init
terraform validate
terraform plan     # revisar: crea EC2, EIP, SG, EBS de datos, IAM, S3 backups; 0 recursos Route53
terraform apply
terraform output public_ip    # anotar el EIP
```

Verificar la instancia (el `user_data` tarda 1-2 min):

```bash
IP=$(terraform output -raw public_ip)
ssh ubuntu@$IP '
  docker --version && docker compose version &&
  swapon --show &&
  mount | grep /mnt/data &&
  ls -ld /mnt/data/pgdata'
```

Debe verse: Docker/Compose, swap 2GB activo, `/mnt/data` montado (en el EBS de datos, NO en root)
y `pgdata` presente. Si `/mnt/data` no está montado, el `user_data` aborta a propósito (guard de
montaje) — revisar el log en `/var/log/cloud-init-output.log`.

---

## 3. Subir configuración y secretos a la instancia

```bash
IP=$(cd infra/terraform && terraform output -raw public_ip)
scp docker-compose.yml Caddyfile ubuntu@$IP:/opt/roadmap-it/
```

Crear `/opt/roadmap-it/.env` en la instancia con los valores REALES de producción:

```
POSTGRES_PASSWORD=<una-password-fuerte>
DATABASE_URL=postgresql://postgres:<misma-password>@postgres:5432/roadmap
DATABASE_URL_UNPOOLED=postgresql://postgres:<misma-password>@postgres:5432/roadmap
AUTH_SECRET=<openssl rand -base64 32>
AUTH_URL=https://roadmap.example.com
APP_URL=https://roadmap.example.com
AUTH_GOOGLE_ID=<...>
AUTH_GOOGLE_SECRET=<...>
ADMIN_EMAILS=ana@example.com,bruno@example.com,carla@example.com,diego@example.com,elena@example.com
ALLOWED_EMAIL_DOMAIN=example.com
# RESEND_API_KEY=...   (opcional)
# ROADMAP_CHAT_KMS_KEY_ID=alias/roadmap-chat-tokens   (opcional, Google Chat; ver docs/google-chat.md)
# AWS_REGION=us-east-1                          (lo necesita el SDK de KMS)
# ROADMAP_GMAIL_ENABLED=true                       (opcional, Gmail; requiere la llave de Chat; ver docs/gmail.md)
# EMAIL_FROM=...        (opcional)
```

> `POSTGRES_PASSWORD` y la password dentro de `DATABASE_URL`/`DATABASE_URL_UNPOOLED` deben coincidir.
> El usuario DEBE ser `postgres` (superusuario con BYPASSRLS) — la migración `enable_rls` habilita
> RLS sin políticas; con otro rol la app queda en denegar-todo.

---

## 4. CI/CD (GitHub Actions → ECR → SSM)

El deploy es **sin SSH ni puertos abiertos ni secretos de larga vida**:

- GitHub Actions se autentica a AWS por **OIDC** (rol `roadmap-it-github-deploy`, trust
  restringido a la rama `main` con el claim `sub` inmutable del repo).
- Buildea la imagen amd64 y la **pushea a ECR privado** (`…/roadmap-it:<sha>`).
- Sube `docker-compose.yml` y `Caddyfile` a `s3://<bucket>/deploy/`.
- Ejecuta el deploy en la instancia vía **SSM Send-Command** (`/usr/local/bin/deploy.sh <imagen>`):
  la instancia hace `aws ecr get-login-password` con su **rol IAM** (sin tokens guardados),
  `docker compose pull`, `up -d` y recarga Caddy.

No hay que configurar secretos en GitHub (el OIDC reemplaza las claves). El repo y el paquete
ECR son **privados**. Requisitos ya provistos por Terraform: repo ECR, rol OIDC, `AmazonSSMManagedInstanceCore`
en el rol de la instancia, y permisos de pull ECR en la instancia.

Disparar: merge a `main` (o `workflow_dispatch`). Verificar el run con `gh run watch`, o en la instancia:

```bash
IP=$(cd infra/terraform && terraform output -raw public_ip)
ssh ubuntu@$IP 'cd /opt/roadmap-it && docker compose ps && grep ^APP_IMAGE= .env'
curl -sSI https://roadmap.example.com/login | head -1
```

> **Nota — `main` protegida por ruleset:** los merges requieren aprobación (con *include administrators*).
> Para un merge de emergencia por admin: deshabilitar temporalmente el ruleset, mergear y re-habilitarlo
> (`gh api -X PUT repos/OWNER/roadmap-it/rulesets/<id> -f enforcement=disabled|active`).

---

## 5. Migrar los datos de Supabase → EC2

```bash
# Dump completo desde Supabase (conexión DIRECTA, puerto 5432)
pg_dump "postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres" \
  -Fc --no-owner --no-privileges -f supabase.dump

# Restore en el Postgres del EC2
IP=$(cd infra/terraform && terraform output -raw public_ip)
scp supabase.dump ubuntu@$IP:/opt/roadmap-it/
ssh ubuntu@$IP '
  cd /opt/roadmap-it
  docker compose exec -T postgres psql -U postgres -c "DROP DATABASE IF EXISTS roadmap WITH (FORCE);"
  docker compose exec -T postgres psql -U postgres -c "CREATE DATABASE roadmap;"
  docker compose exec -T postgres pg_restore -U postgres -d roadmap --no-owner --no-privileges /opt/roadmap-it/supabase.dump'

# Verificar integridad y que migrate quede no-op
ssh ubuntu@$IP 'cd /opt/roadmap-it && docker compose exec -T postgres psql -U postgres -d roadmap -c "SELECT count(*) FROM \"User\"; SELECT count(*) FROM \"Project\"; SELECT count(*) FROM \"_prisma_migrations\";"'
ssh ubuntu@$IP 'cd /opt/roadmap-it && docker compose restart app && sleep 15 && docker compose logs app | tail -20'   # "No pending migrations to apply"
```

Warnings de RLS/roles inexistentes en el restore son tolerables (`--no-owner --no-privileges`).

---

## 6. Cutover de DNS

1. (Día previo, opcional) Bajar el TTL del registro actual de `roadmap.example.com` (que apunta a
   Vercel) a 60s en Route 53, para acelerar la propagación.
2. Ventana de corte: poner Vercel en pausa / avisar, y correr un último dump delta (paso 5) para
   capturar cambios de último momento.
3. Ejecutar el cutover (crea/gestiona el A record → EIP con `allow_overwrite`):

```bash
cd infra/terraform
terraform apply -var="dns_cutover=true" -var="dns_ttl=60"
```

4. Verificar propagación y TLS:

```bash
dig +short roadmap.example.com                       # debe devolver el EIP
curl -sSI https://roadmap.example.com | head -5       # HTTP/2 200 o 307, cert válido de Caddy
```

Si el cert aún no emitió, esperar 1-2 min tras la propagación (Caddy pide el cert al primer tráfico).

5. Verificación funcional:
   - Login con Google (`@example.com`). El redirect URI NO cambió
     (`https://roadmap.example.com/api/auth/callback/google`) → no hay que tocar Google OAuth.
   - Datos completos (proyectos, usuarios, roadmaps).
   - Exportaciones PDF/Excel, notificaciones in-app.

**Rollback rápido:** reapuntar manualmente el registro `roadmap.example.com` a Vercel en Route 53
(el `terraform apply -var="dns_cutover=false"` NO re-crea el registro de Vercel).

---

## 7. Retirar Vercel (post-cutover, cuando esté estable)

- Borrar `vercel.json` y la carpeta local `.vercel/` del repo; reescribir `.env.production.example`
  para el deploy en EC2 (conexión local, sin pooler/Supabase); actualizar el README (Task 14 del plan).
- En el dashboard de Vercel, pausar/eliminar el proyecto `roadmap-it`.

---

## Operación cotidiana

- **Deploy:** merge a `main` → GitHub Actions despliega solo.
- **Backups:** cron nightly 03:00 UTC → `s3://CHANGE-ME-roadmap-it-backups/` (retención 30 días,
  con guard de tamaño mínimo). Probar a mano: `ssh ubuntu@$IP 'sudo /usr/local/bin/backup-db.sh'`
  y `aws s3 ls s3://CHANGE-ME-roadmap-it-backups/`.
- **Restore desde backup:** traer el `.dump` de S3 y `pg_restore` como en el paso 5.
- **Cambios en `docker-compose.yml`/`Caddyfile`:** el workflow los `scp`ea en cada deploy; también
  se pueden copiar a mano a `/opt/roadmap-it/`.
- **Hardening pendiente (opcional):** pinear las GitHub Actions (`docker/*`) a SHA; setear
  `APP_IMAGE` a un `:<sha>` fijo en el `.env` para reproducibilidad/rollback (deploy.sh ya lo fija por deploy).

### Vaciar el trabajo cargado (empezar de cero sin perder accesos)

Borra proyectos, fases, tareas, sprints y todo lo que cuelga de ellos. **Conserva**
usuarios, squads, roadmaps, categorías y los factores de estimación, así nadie
pierde su acceso ni hay que reconfigurar el squad.

En el host no se puede correr el script directo: `tsx` no está en la imagen de
producción y el contenedor de Postgres no publica puerto. Se corre el SQL que el
propio script emite, para que las dos vías no se desincronicen.

```bash
# 1. Backup ANTES. No es opcional: esto no se deshace.
ssh ubuntu@$IP 'sudo /usr/local/bin/backup-db.sh'
aws s3 ls s3://CHANGE-ME-roadmap-it-backups/ | tail -3

# 2. Ver qué se va a borrar, sin aplicar (desde la laptop, contra la base local)
npm run db:reset:work

# 3. Generar el SQL y correrlo en el host
npm run --silent db:reset:work -- --sql > /tmp/reset.sql
scp /tmp/reset.sql ubuntu@$IP:/tmp/
ssh ubuntu@$IP 'cd /opt/roadmap-it && docker compose exec -T postgres \
  psql -U postgres -d roadmap -v ON_ERROR_STOP=1 -f /tmp/reset.sql'
```

Va todo en una transacción: si algo falla, no queda a medias. La última consulta
del script imprime los conteos, que tienen que dar **0 en proyectos, tareas y
sprints**.

Si hay que volver atrás: `pg_restore` del `.dump` de S3, como en el paso 5.

### Hardening de seguridad diferido (de reviews automáticos)

- **~~Pinear la host key SSH en CI~~ — YA NO APLICA.** El CI dejó de usar SSH: despliega por
  **SSM** (sin puertos ni host keys). El único uso de SSH es el acceso administrativo puntual.
- **[opcional] Correr el contenedor como usuario no-root.** El `Dockerfile` no declara `USER`.
  Agregar `USER node` requiere `chown` de `/app` (y asegurar que `next start` pueda escribir
  `.next/cache`) — probar el build antes de adoptarlo. Riesgo bajo hoy: la app está detrás de auth
  y es interna.
- **[opcional] Verificar la firma del AWS CLI en `user_data.sh`.** Hoy se baja e instala el zip
  sin verificar firma GPG. Agregar la importación de la clave pública de AWS CLI y `gpg --verify`
  del `.sig` antes de `unzip`/`install`.
