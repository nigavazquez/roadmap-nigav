-- Gmail como fuente de lectura y borradores, por persona (capacidad
-- `gmail-source`).
--
-- Escrita a mano, como el resto de la historia del repo (ver
-- 20260925120000_chat_source). El SQL de la tabla sale de `prisma migrate diff
-- --from-config-datasource --to-schema`, sin los `DROP INDEX` de "Project" que
-- ese diff arrastra.
--
-- Qué guarda: el permiso de Google de cada persona, cifrado con KMS. Ningún
-- correo ni ningún borrador.
--
-- REVERSIBILIDAD: total.
--
--   DROP TRIGGER "gmail_source_drop_on_user_exit" ON "User";
--   DROP FUNCTION "gmail_source_drop_on_user_exit"();
--   DROP TABLE "GmailConnection";
--
-- Lo que NO toca: ninguna tabla existente, ninguna fila existente, ni la
-- conexión a Chat.

CREATE TABLE "GmailConnection" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "encryptedRefreshToken" TEXT NOT NULL,
    "grantedScopes" TEXT[],
    "connectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "GmailConnection_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "GmailConnection_userId_key" ON "GmailConnection"("userId");

ALTER TABLE "GmailConnection" ADD CONSTRAINT "GmailConnection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Row Level Security. `access-and-audit` exige que la misma migración que crea
-- una tabla la habilite.
ALTER TABLE "GmailConnection" ENABLE ROW LEVEL SECURITY;

-- La conexión muere con la persona, por el mismo motivo que la de Chat: la baja
-- y el borrado del padrón son UPDATE y la cascada sólo corre en un DELETE.
-- Trigger propio y no una reescritura del de Chat: cada fuente trae su limpieza
-- y se revierte sola.
CREATE OR REPLACE FUNCTION "gmail_source_drop_on_user_exit"() RETURNS trigger AS $$
BEGIN
  DELETE FROM "GmailConnection" WHERE "userId" = NEW."id";
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "gmail_source_drop_on_user_exit"
AFTER UPDATE OF "isActive", "deletedAt" ON "User"
FOR EACH ROW
WHEN (NEW."isActive" = false OR NEW."deletedAt" IS NOT NULL)
EXECUTE FUNCTION "gmail_source_drop_on_user_exit"();
