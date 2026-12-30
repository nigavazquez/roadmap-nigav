# Roadmap IT — Gestión de proyectos de Infraestructura

Aplicación web para planificar y hacer seguimiento de **roadmaps, proyectos,
tareas y subtareas** del área de Infraestructura IT: avance, responsables,
fechas planificadas vs. reales, dependencias, riesgos, bloqueos, prioridades,
SLA e impacto en el negocio.

Preparada para múltiples roadmaps (trimestres, años y áreas). El primer roadmap
precargado es **Q3 2026 – Infraestructura IT**.

[Ver capturas del sistema](docs/capturas.md)

## Stack

- **Next.js 16** (App Router, React 19) + **TypeScript**
- **Tailwind CSS v4** + componentes propios (Radix UI + CVA)
- **PostgreSQL** + **Prisma 7** (driver adapter `@prisma/adapter-pg`)
- **Auth.js v5** (NextAuth) con Google OAuth restringido al dominio corporativo
- **Zod** para validación · **Vitest** para pruebas
- Despliegue en **AWS EC2** (Docker Compose: Postgres + app + Caddy). Ver `docs/runbook-aws.md`.

> **Nota sobre Turbopack:** en Next 16, `dev`/`build` usan Turbopack por defecto.
> En esta máquina el binario nativo de Turbopack falla (`Illegal instruction`),
> por lo que los scripts `dev` y `build` usan **webpack** (`--webpack`).
> Si tu entorno soporta Turbopack, podés usar `npm run dev:turbo` / `build:turbo`.

## Estado actual — MVP (Fase 1) completo

Implementado y verificado (`test` + `typecheck` + `lint` + `build` OK; incluye
tests de integración contra la base real):

**Fundaciones**
- Autenticación con Google + **bloqueo de dominio `@example.com`** (split-config
  edge/node de Auth.js; sesión JWT). Protección con `proxy.ts` + validación en
  servidor. **RBAC** central (Admin, Gerencia, Líder, Colaborador).
- **Modelo de datos completo** en Prisma con **soft-delete** automático,
  **auditoría**, dependencias e índices. Fechas en **zona horaria de Argentina**.
- **Design system** (Button, Card, Badge, Progress, Table, Dialog, Select,
  Avatar, Dropdown, Semáforo, StatCard, EmptyState, Skeleton) con **modo
  claro/oscuro**. Shell con sidebar + header + estados de carga/error/404.

**Módulos de negocio**
- **Roadmaps**: CRUD con estados, presupuesto, avance; vista lista + detalle.
- **Proyectos**: CRUD con equipo, contexto de negocio, KPIs, fechas plan vs.
  real; filtros; detalle 360. Regla: no completar con tareas críticas abiertas
  (bypass admin).
- **Tareas y subtareas**: árbol ilimitado, responsables/colaboradores, **avance
  automático propagado** (subtarea → tarea → proyecto) con override manual,
  sugerencia de completar el padre, regla de tarea crítica (responsable + fecha).
- **Vista de lista** `/tasks`: filtros, búsqueda, orden, paginación, días
  restantes e indicadores de vencimiento (rojo/amarillo).
- **Dashboard** con datos reales: tarjetas, distribución por estado/prioridad,
  presupuesto plan vs. ejecutado, próximas a vencer, proyectos bloqueados y
  actividad reciente.
- **Historial** `/activity`: auditoría de solo lectura con filtro y paginación.

**Fase 2 (completa):** Kanban (drag & drop), Calendario (mes/semana/día), Gantt
(línea de tiempo), Riesgos (nivel prob×impacto), Bloqueos, Hitos + entregables,
KPIs con semáforo.

**Fase 3 (completa):** Notificaciones in-app (campana + disparadores),
comentarios con menciones y respuestas, adjuntos por enlace/evidencia,
exportaciones CSV/Excel (listados) y PDF (informe ejecutivo), dashboard
ejecutivo avanzado.

**Pendiente / Fase 4:** subida de archivos reales (Supabase Storage), emails
automáticos, integraciones (Google Workspace, Azure DevOps, ticketera).

## Requisitos

- Node.js 20+ (probado con Node 24)
- Una base PostgreSQL (local con Docker, o cualquier proveedor gestionado)
- Credenciales de Google OAuth

## Puesta en marcha local

```bash
# 1. Instalar dependencias
npm install

# 2. Configurar variables de entorno
cp .env.example .env
#   Completá DATABASE_URL, DIRECT_URL, AUTH_SECRET y las credenciales de Google.
#   Generá el secreto con:  npx auth secret

# 3. Generar el cliente Prisma y aplicar el esquema a la base
npm run db:generate
npm run db:migrate       # crea la primera migración y las tablas

# 4. Cargar datos iniciales (roadmap Q3 2026 + iniciativas)
npm run db:seed

# 5. Levantar el entorno de desarrollo
npm run dev              # http://localhost:3000
```

### Scripts útiles

| Script | Descripción |
|---|---|
| `npm run dev` | Desarrollo (webpack) |
| `npm run build` / `npm start` | Build de producción y arranque |
| `npm run typecheck` | Chequeo de tipos |
| `npm run test` | Pruebas unitarias (Vitest) |
| `npm run db:migrate` | Migraciones de Prisma (dev) |
| `npm run db:deploy` | Aplicar migraciones (producción) |
| `npm run db:seed` | Cargar datos iniciales |
| `npm run db:studio` | Prisma Studio |

## Configurar PostgreSQL

Para desarrollo local, cualquier PostgreSQL sirve (por ejemplo, uno en Docker).
Seteá en `.env`:

- **DATABASE_URL** (runtime, usada por el driver adapter en `src/lib/prisma.ts`).
- **DATABASE_URL_UNPOOLED** (migraciones/seed, definida en `prisma.config.ts`).

Con un Postgres local, ambas apuntan a la misma base directa. Si usás un
proveedor con pooler (PgBouncer), `DATABASE_URL` puede ser la pooled y
`DATABASE_URL_UNPOOLED` la directa.

> En producción (AWS) ambas apuntan al Postgres del mismo host (ver
> `docs/runbook-aws.md` y `.env.production.example`).

> Prisma 7 usa un *driver adapter* (`@prisma/adapter-pg`) en runtime, y
> `DATABASE_URL_UNPOOLED` para migraciones (`prisma.config.ts`).

## Configurar Google OAuth

1. [Google Cloud Console](https://console.cloud.google.com) → **APIs & Services
   → Credentials → Create Credentials → OAuth client ID** (tipo *Web*).
2. **Authorized redirect URIs**:
   - Local: `http://localhost:3000/api/auth/callback/google`
   - Producción: `https://<tu-dominio>/api/auth/callback/google`
3. Copiá el *Client ID* y *Client Secret* en `AUTH_GOOGLE_ID` /
   `AUTH_GOOGLE_SECRET`.
4. El acceso queda restringido a `ALLOWED_EMAIL_DOMAIN` (obligatoria: sin
   ella nadie puede entrar). Los emails de `ADMIN_EMAILS` inician como **Administrador**.

## Desplegar en AWS

El deploy corre en una instancia **EC2** con **Docker Compose** (Postgres + app
Next.js + Caddy con HTTPS automático). La infraestructura está en Terraform
(`infra/terraform/`, state en S3) y las migraciones se aplican solas al arrancar
el contenedor (`prisma migrate deploy` en el entrypoint).

El runbook completo (aprovisionamiento, deploy, backups, migración de datos y
cutover de DNS) está en **`docs/runbook-aws.md`**. Las variables de entorno de
producción están documentadas en `.env.production.example`.

Resumen del pipeline: push a `main` → GitHub Actions buildea la imagen (amd64) →
GHCR → deploy en el EC2. El dominio `roadmap.example.com` se gestiona en Route 53.

## Estructura del proyecto

```
src/
├── app/
│   ├── (auth)/login/          # login (fuera del shell)
│   ├── (app)/                 # área autenticada (sidebar + header)
│   │   ├── dashboard/  roadmaps/  projects/  tasks/
│   │   ├── settings/  admin/users/
│   │   └── layout.tsx  loading.tsx  error.tsx
│   ├── api/auth/[...nextauth] # handlers de Auth.js
│   └── layout.tsx  page.tsx  not-found.tsx
├── components/
│   ├── ui/                    # design system
│   ├── layout/                # sidebar, header, user-menu, nav
│   └── shared/                # StatCard, EmptyState, Semaphore, ...
├── config/enums.ts            # enums + labels ES + tonos (edge-safe)
├── lib/
│   ├── prisma.ts              # cliente + soft-delete
│   ├── auth/                  # config (edge), edge, index (node), actions
│   ├── rbac/                  # permissions + session/authorize
│   ├── dates.ts  business.ts  utils.ts  errors.ts
├── proxy.ts                   # protección de rutas (Next 16)
└── types/next-auth.d.ts
prisma/
├── schema.prisma  seed.ts
prisma.config.ts               # config de Prisma 7 (migraciones)
```

## Seguridad

- Autorización en doble capa: `proxy.ts` (rutas) + `authorize()` en el servidor.
- Validación con Zod, errores tipados que no exponen detalles internos.
- Eliminación lógica y auditoría preparadas en el modelo de datos.
- Variables sensibles solo en `.env` (no versionado).
