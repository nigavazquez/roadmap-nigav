-- Período de compromiso del proyecto (cambio `project-commitment-period`).
--
-- Escrita a mano, como el resto de la historia del repo. El SQL sale de `prisma
-- migrate diff --from-config-datasource --to-schema`, sin los `DROP INDEX` de
-- "Project" que ese diff arrastra y que no son de este cambio.
--
-- Qué agrega: el trimestre en que el squad se compromete a trabajar cada
-- proyecto, guardado como tipo + rango para que un intervalo más corto sea un
-- valor más del enum.
--
-- Lo que NO toca: ninguna fila existente. Todos los proyectos quedan sin
-- período.
--
-- REVERSIBILIDAD: total.
--
--   ALTER TABLE "Project" DROP CONSTRAINT "Project_commit_period_check",
--     DROP COLUMN "commitKind", DROP COLUMN "commitStart",
--     DROP COLUMN "commitEnd";
--   DROP TYPE "CommitPeriodKind";

CREATE TYPE "CommitPeriodKind" AS ENUM ('QUARTER');

ALTER TABLE "Project" ADD COLUMN "commitKind" "CommitPeriodKind",
ADD COLUMN "commitStart" TIMESTAMP(3),
ADD COLUMN "commitEnd" TIMESTAMP(3);

-- Los tres van juntos o ninguno, y el rango no se invierte. Un período a
-- medias no tiene etiqueta ni se puede filtrar.
ALTER TABLE "Project" ADD CONSTRAINT "Project_commit_period_check" CHECK (
  ("commitKind" IS NULL AND "commitStart" IS NULL AND "commitEnd" IS NULL)
  OR ("commitKind" IS NOT NULL AND "commitStart" IS NOT NULL
      AND "commitEnd" IS NOT NULL AND "commitStart" <= "commitEnd")
);
