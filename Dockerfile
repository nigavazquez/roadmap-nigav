# syntax=docker/dockerfile:1

# ---- build (deps completas: compila Next) ----
FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
# La app es SSR/dinámica (Auth.js), no consulta la DB en build. Una URL dummy
# válida alcanza para instanciar PrismaClient sin conectar.
ENV DATABASE_URL="postgresql://build:build@localhost:5432/build"
ENV DATABASE_URL_UNPOOLED="postgresql://build:build@localhost:5432/build"
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npx prisma generate
# El commit, para la protección contra desfase de versiones (ver next.config.ts).
# Va recién acá porque cambia en cada build e invalida las capas que siguen.
ARG NEXT_DEPLOYMENT_ID
ENV NEXT_DEPLOYMENT_ID=$NEXT_DEPLOYMENT_ID
RUN npm run build
# .next/cache no se necesita en runtime.
RUN rm -rf .next/cache

# ---- prod-deps (solo dependencias de producción + cliente Prisma) ----
FROM node:22-bookworm-slim AS prod-deps
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
ENV DATABASE_URL="postgresql://build:build@localhost:5432/build"
ENV DATABASE_URL_UNPOOLED="postgresql://build:build@localhost:5432/build"
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
# Solo prod: incluye el CLI de prisma + dotenv (movidos a dependencies) para el
# `prisma migrate deploy` del entrypoint. Excluye typescript, eslint, vitest, etc.
RUN npm ci --omit=dev --ignore-scripts && npx prisma generate && npm cache clean --force

# ---- runner (imagen final, mínima) ----
FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
# `next start` vuelve a leer next.config.ts: sin la variable acá, el servidor
# arrancaría sin el deploymentId con que se compiló el cliente.
ARG NEXT_DEPLOYMENT_ID
ENV NEXT_DEPLOYMENT_ID=$NEXT_DEPLOYMENT_ID
# node_modules de producción (con el cliente Prisma generado y el CLI).
COPY --from=prod-deps /app/node_modules ./node_modules
# Config + schema/migraciones para `prisma migrate deploy`.
COPY --from=build /app/package.json /app/prisma.config.ts /app/next.config.ts ./
COPY --from=build /app/prisma ./prisma
# Salida de Next (sin cache) + assets estáticos.
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
COPY docker/entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh
# El proceso no corre como root. `node` (uid 1000) ya viene en la imagen base.
# Sólo `.next` necesita ser suyo: Next escribe ahí en caliente (la caché de
# imágenes y de fetch); el resto lo lee y nada más, así que queda de root y no
# se puede modificar desde adentro del contenedor.
RUN chown -R node:node /app/.next
USER node
EXPOSE 3000
ENTRYPOINT ["/entrypoint.sh"]
