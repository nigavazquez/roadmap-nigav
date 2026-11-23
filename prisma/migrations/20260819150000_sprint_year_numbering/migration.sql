-- Renumera los sprints por año.
--
-- Azure DevOps numera de corrido desde que arrancó el proyecto ("Sprint 43"),
-- lo que no ubica a nadie. Se pasa a año + número dentro del año, con el
-- nombre derivado ("Sprint 17 · 2026").

-- DropIndex
DROP INDEX "Sprint_squadId_name_key";

-- AlterTable: primero nullable, porque ya hay filas cargadas.
ALTER TABLE "Sprint" ADD COLUMN "number" INTEGER,
ADD COLUMN "year" INTEGER;

-- Backfill.
--
-- El número dentro del año sale de la cadencia quincenal: cuántos períodos de
-- 14 días separan al sprint del primero que arrancó ese año. Como el primer
-- sprint del año cae siempre dentro de los primeros 14 días de enero, alcanza
-- con contar los períodos desde el 1 de enero.
UPDATE "Sprint"
SET "year" = EXTRACT(YEAR FROM "startDate")::int,
    "number" = FLOOR(
      ("startDate"::date - MAKE_DATE(EXTRACT(YEAR FROM "startDate")::int, 1, 1)) / 14.0
    )::int + 1;

UPDATE "Sprint" SET "name" = 'Sprint ' || "number" || ' · ' || "year";

-- Recién ahora se pueden marcar obligatorias.
ALTER TABLE "Sprint" ALTER COLUMN "number" SET NOT NULL,
ALTER COLUMN "year" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Sprint_squadId_year_number_key" ON "Sprint"("squadId", "year", "number");
