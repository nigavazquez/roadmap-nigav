import "dotenv/config";
import { defineConfig, env } from "prisma/config";

/**
 * Configuración de Prisma 7 para comandos de CLI (migrate / db / studio).
 *
 * - `datasource.url` usa DATABASE_URL_UNPOOLED: una conexión DIRECTA (no pooled)
 *   a Postgres, requerida por Prisma Migrate (en Neon/Vercel es la conexión sin
 *   el sufijo "-pooler").
 * - El PrismaClient en runtime usa un driver adapter (ver src/lib/prisma.ts) con
 *   DATABASE_URL (conexión pooled).
 */
export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    url: env("DATABASE_URL_UNPOOLED"),
  },
  migrations: {
    seed: "tsx prisma/seed.ts",
  },
});
