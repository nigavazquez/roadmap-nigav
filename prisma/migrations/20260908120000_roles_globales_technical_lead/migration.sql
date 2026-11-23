-- Un solo eje de permiso.
--
--   1. `MEMBER` pasa a llamarse `DEVELOPER` y aparece `TECHNICAL_LEAD`.
--   2. Quien conduce un squad deja de declararse en `Squad.leadId` y pasa a
--      declararse en su rol.
--   3. `ProjectMember.role` y el enum `ProjectRole` desaparecen: la pertenencia
--      a un proyecto deja de otorgar permisos.
--
-- Va en una sola migración atómica, igual que
-- `20260831095405_stakeholder_y_tribu_derivada` y por la misma razón: el
-- entrypoint corre `prisma migrate deploy` y recién después la aplicación
-- escucha (ver docker/entrypoint.sh), en una sola instancia. No hay ventana en
-- la que código viejo escriba contra el esquema nuevo.
--
-- Postgres no sabe quitar un valor de un enum, así que el tipo se recrea. El
-- `USING` traduce las filas en el mismo paso, que es lo que permite que todo
-- entre en una transacción: un `ADD VALUE` no se puede usar en la misma
-- transacción en que se agrega.
--
-- EL ORDEN IMPORTA: el paso 2 lee `Squad.leadId`, que el paso 3 borra. Invertirlos
-- deja a todos los líderes como DEVELOPER y sin forma de saber quiénes eran.

-- --------------------------------------------------------------------------
-- 1. El enum: MEMBER -> DEVELOPER, y entra TECHNICAL_LEAD
-- --------------------------------------------------------------------------
ALTER TYPE "GlobalRole" RENAME TO "GlobalRole_old";

CREATE TYPE "GlobalRole" AS ENUM ('ADMIN', 'TECHNICAL_LEAD', 'DEVELOPER', 'STAKEHOLDER');

ALTER TABLE "User" ALTER COLUMN "role" DROP DEFAULT;

ALTER TABLE "User"
  ALTER COLUMN "role" TYPE "GlobalRole"
  USING (
    CASE WHEN "role"::text = 'MEMBER' THEN 'DEVELOPER' ELSE "role"::text END
  )::"GlobalRole";

ALTER TABLE "User" ALTER COLUMN "role" SET DEFAULT 'DEVELOPER';

DROP TYPE "GlobalRole_old";

-- --------------------------------------------------------------------------
-- 2. Quien conducía un squad ahora lo dice su rol
--
-- Sólo se promueve a quien lidera un squad **activo**, está **activo**, y quedó
-- como DEVELOPER en el paso 1. Los otros casos se dejan como están a propósito:
--
--   - Un líder que además es ADMIN ya puede más que un Technical Lead.
--   - Uno que figure como STAKEHOLDER se queda: promoverlo le daría escritura
--     que hoy no tiene, y si es un error de datos hay que verlo, no taparlo.
--   - Uno inactivo no necesita permisos; si vuelve, se le asigna el rol.
--
-- El conteo de los casos que esta condición deja afuera se hace ANTES de correr
-- la migración: la consulta está en
-- `openspec/changes/roles-globales-technical-lead/padron.sql`.
-- --------------------------------------------------------------------------
UPDATE "User" u
SET "role" = 'TECHNICAL_LEAD'
WHERE u."role" = 'DEVELOPER'
  AND u."isActive"
  AND EXISTS (
    SELECT 1 FROM "Squad" s
    WHERE s."leadId" = u.id
      AND s."isActive"
      AND s."deletedAt" IS NULL
  );

-- --------------------------------------------------------------------------
-- 3. Se van los dos ejes que sobran
--
-- `leadId` recién acá, después de haberlo leído. `ProjectMember.role` y su
-- enum, que ya no decide nada: la fila queda como registro de quién trabaja en
-- el proyecto.
-- --------------------------------------------------------------------------
ALTER TABLE "Squad" DROP CONSTRAINT IF EXISTS "Squad_leadId_fkey";
ALTER TABLE "Squad" DROP COLUMN "leadId";

ALTER TABLE "ProjectMember" DROP COLUMN "role";
DROP TYPE "ProjectRole";
