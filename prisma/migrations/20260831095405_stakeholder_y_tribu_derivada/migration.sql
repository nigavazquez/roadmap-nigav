-- Alinear identidad y roles.
--
--   1. `MANAGER` pasa a llamarse `STAKEHOLDER`.
--   2. `User.tribe` se elimina: la tribu se deriva de `Squad.tribes` del squad
--      de la persona.
--
-- Va en una sola migración atómica y no en dos pasos con los dos valores del
-- enum conviviendo. El baile de dos pasos existe para despliegues rodantes,
-- donde código viejo y esquema nuevo coexisten un rato. Acá no pasa: el
-- entrypoint corre `prisma migrate deploy` y recién después la aplicación
-- escucha (ver docker/entrypoint.sh), en una sola instancia. No hay ventana en
-- la que alguien escriba 'MANAGER' contra el esquema nuevo.
--
-- Postgres no sabe quitar un valor de un enum, así que el tipo se recrea. El
-- `USING` hace la traducción de las filas en el mismo paso, que es lo que
-- permite que todo esto entre en una transacción: un `ADD VALUE` no se puede
-- usar en la misma transacción en que se agrega.

ALTER TYPE "GlobalRole" RENAME TO "GlobalRole_old";

CREATE TYPE "GlobalRole" AS ENUM ('ADMIN', 'STAKEHOLDER', 'MEMBER');

ALTER TABLE "User" ALTER COLUMN "role" DROP DEFAULT;

ALTER TABLE "User"
  ALTER COLUMN "role" TYPE "GlobalRole"
  USING (
    CASE WHEN "role"::text = 'MANAGER' THEN 'STAKEHOLDER' ELSE "role"::text END
  )::"GlobalRole";

ALTER TABLE "User" ALTER COLUMN "role" SET DEFAULT 'MEMBER';

DROP TYPE "GlobalRole_old";

-- La tribu deja de ser un dato propio. Antes de llegar acá hay que haber
-- verificado que la tribu derivada del squad coincide con la columna para todo
-- el padrón: la consulta está en docs/pertenencia-al-squad.md.
DROP INDEX IF EXISTS "User_tribe_idx";
ALTER TABLE "User" DROP COLUMN "tribe";
