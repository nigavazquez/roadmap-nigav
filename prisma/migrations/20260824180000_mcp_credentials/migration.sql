-- Credenciales del servidor MCP, por persona.
--
-- Migración escrita a mano, como el resto de la historia del repo: `prisma
-- migrate dev` no funciona acá porque la migración 20260722000000_enable_rls
-- habilita RLS sobre "_prisma_migrations", tabla que no existe en la base
-- sombra. El SQL sale de `prisma migrate diff --from-config-datasource
-- --to-schema`.
--
-- Sin borrado lógico a propósito: revocar es borrar la fila. Una credencial
-- "eliminada" que todavía validara sería lo peor posible.

-- CreateTable
CREATE TABLE "McpCredential" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "hint" TEXT NOT NULL,
    "lastUsedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "McpCredential_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "McpCredential_tokenHash_key" ON "McpCredential"("tokenHash");

-- CreateIndex
CREATE INDEX "McpCredential_userId_idx" ON "McpCredential"("userId");

-- AddForeignKey
ALTER TABLE "McpCredential" ADD CONSTRAINT "McpCredential_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Row Level Security. `access-and-audit` exige que la misma migración que crea
-- una tabla la habilite.
ALTER TABLE "McpCredential" ENABLE ROW LEVEL SECURITY;
