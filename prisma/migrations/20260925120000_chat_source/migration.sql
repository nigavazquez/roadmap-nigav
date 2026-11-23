-- Google Chat como fuente de lectura, por persona (capacidad `chat-source`).
--
-- Migración escrita a mano, como el resto de la historia del repo: `prisma
-- migrate dev` no funciona acá porque la migración 20260722000000_enable_rls
-- habilita RLS sobre "_prisma_migrations", tabla que no existe en la base
-- sombra. El SQL de las tablas sale de `prisma migrate diff
-- --from-config-datasource --to-schema`, sin los `DROP INDEX` de "Project" que
-- ese diff arrastra y que no son de este cambio.
--
-- Qué guarda: el permiso de Google de cada persona, cifrado con KMS, y los
-- espacios que eligió. Ningún mensaje.
--
-- Sin borrado lógico a propósito, como "McpCredential": desconectar es borrar
-- la fila.
--
-- REVERSIBILIDAD: total. Son dos tablas nuevas, una función y un trigger. Un
-- DROP de los cuatro devuelve la base a su forma anterior; lo único que se
-- pierde son las conexiones hechas desde este despliegue.
--
-- Lo que NO toca: ninguna tabla existente, ninguna fila existente.

-- CreateTable
CREATE TABLE "GoogleChatConnection" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "encryptedRefreshToken" TEXT NOT NULL,
    "grantedScopes" TEXT[],
    "connectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "GoogleChatConnection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatSpaceSelection" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "spaceName" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "spaceType" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatSpaceSelection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GoogleChatConnection_userId_key" ON "GoogleChatConnection"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "ChatSpaceSelection_userId_spaceName_key" ON "ChatSpaceSelection"("userId", "spaceName");

-- AddForeignKey
ALTER TABLE "GoogleChatConnection" ADD CONSTRAINT "GoogleChatConnection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatSpaceSelection" ADD CONSTRAINT "ChatSpaceSelection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Row Level Security. `access-and-audit` exige que la misma migración que crea
-- una tabla la habilite.
ALTER TABLE "GoogleChatConnection" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ChatSpaceSelection" ENABLE ROW LEVEL SECURITY;


-- La conexión muere con la persona.
--
-- `ON DELETE CASCADE` no alcanza: en esta aplicación borrar a una persona es
-- marcar `deletedAt`, y darla de baja es poner `isActive` en falso. Los dos son
-- un UPDATE, y la cascada sólo corre en un DELETE. Llamar a la desconexión desde
-- cada camino de baja depende de que nadie se olvide; este trigger ve todos los
-- caminos, incluidos un script o un SQL a mano.
--
-- No revoca el permiso ante Google, porque desde la base no se puede. No hace
-- falta: se borra la única copia, y suspender la cuenta de Workspace ya revoca
-- los permisos de terceros.
CREATE OR REPLACE FUNCTION "chat_source_drop_on_user_exit"() RETURNS trigger AS $$
BEGIN
  DELETE FROM "GoogleChatConnection" WHERE "userId" = NEW."id";
  DELETE FROM "ChatSpaceSelection" WHERE "userId" = NEW."id";
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "chat_source_drop_on_user_exit"
AFTER UPDATE OF "isActive", "deletedAt" ON "User"
FOR EACH ROW
WHEN (NEW."isActive" = false OR NEW."deletedAt" IS NOT NULL)
EXECUTE FUNCTION "chat_source_drop_on_user_exit"();
