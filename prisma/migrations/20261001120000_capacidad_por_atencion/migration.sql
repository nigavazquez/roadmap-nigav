-- Capacidad por atención humana (cambio `capacidad-por-atencion`).
--
-- Migración escrita a mano, como el resto de la historia del repo: `prisma
-- migrate dev` no funciona acá por la RLS sobre "_prisma_migrations" (ver
-- 20260925120000_chat_source). El SQL sale de `prisma migrate diff
-- --from-config-datasource --to-schema`, sin los `DROP INDEX` de "Project" que
-- ese diff arrastra y que no son de este cambio.
--
-- Qué agrega: el modelo de capacidad y el tope de WIP de cada squad, el tamaño
-- por atención de cada tarea, el tipo de trabajo KTLO y las horas de KTLO por
-- persona y sprint.
--
-- Lo que NO toca: ninguna fila existente. Todos los squads quedan en HOURS —que
-- es la pantalla de siempre—, ninguna tarea recibe tamaño y ningún tipo de
-- trabajo cambia.
--
-- REVERSIBILIDAD: total mientras nadie use KTLO; si alguien lo usó, el paso 3
-- lo pasa a OTHER.
--
--   1. ALTER TABLE "Task" DROP COLUMN "size";
--      ALTER TABLE "Squad" DROP COLUMN "capacityModel", DROP COLUMN "wipLimit";
--      ALTER TABLE "SprintCapacity" DROP COLUMN "ktloPlannedHours",
--        DROP COLUMN "ktloActualHours";
--   2. DROP TYPE "AttentionSize"; DROP TYPE "CapacityModel";
--   3. Un valor de enum no se borra con DROP: hay que recrear el tipo.
--      UPDATE "Task" SET "workKind" = 'OTHER' WHERE "workKind" = 'KTLO';
--      UPDATE "ProposedTask" SET "workKind" = 'OTHER' WHERE "workKind" = 'KTLO';
--      UPDATE "EstimationFactor" SET "workKind" = 'OTHER' WHERE "workKind" = 'KTLO';
--        (sólo si alguien cargó un factor para KTLO; si ya hay uno para OTHER,
--        borrar el de KTLO en vez de actualizarlo)
--      ALTER TYPE "WorkKind" RENAME TO "WorkKind_old";
--      CREATE TYPE "WorkKind" AS ENUM ('BUILD', 'INTEGRATION', 'INFRA',
--        'GOVERNANCE', 'DISCOVERY', 'TECH_DEBT', 'OTHER');
--      ALTER TABLE "Task" ALTER COLUMN "workKind" TYPE "WorkKind"
--        USING "workKind"::text::"WorkKind";
--      ALTER TABLE "EstimationFactor" ALTER COLUMN "workKind" TYPE "WorkKind"
--        USING "workKind"::text::"WorkKind";
--      ALTER TABLE "ProposedTask" ALTER COLUMN "workKind" TYPE "WorkKind"
--        USING "workKind"::text::"WorkKind";
--      DROP TYPE "WorkKind_old";
--   4. DELETE FROM "_prisma_migrations"
--        WHERE migration_name = '20261001120000_capacidad_por_atencion';

-- CreateEnum
CREATE TYPE "CapacityModel" AS ENUM ('HOURS', 'ATTENTION');

-- CreateEnum
CREATE TYPE "AttentionSize" AS ENUM ('S', 'M', 'L');

-- AlterEnum
ALTER TYPE "WorkKind" ADD VALUE 'KTLO';

-- AlterTable
ALTER TABLE "SprintCapacity" ADD COLUMN     "ktloActualHours" DECIMAL(6,2),
ADD COLUMN     "ktloPlannedHours" DECIMAL(6,2);

-- AlterTable
ALTER TABLE "Squad" ADD COLUMN     "capacityModel" "CapacityModel" NOT NULL DEFAULT 'HOURS',
ADD COLUMN     "wipLimit" INTEGER NOT NULL DEFAULT 3;

-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "size" "AttentionSize";
