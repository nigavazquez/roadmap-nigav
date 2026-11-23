-- Los sprints pasan a ser del área, no de cada squad.
--
-- La cadencia quincenal es del área: tener 26 sprints por squad con las mismas
-- fechas era redundante, y obligaba a comparar calendarios paralelos para mirar
-- un mismo período.
--
-- Los sprints existentes se borran, no se migran. Migrarlos exigiría elegir cuál
-- de los calendarios por squad sobrevive, y cualquiera de esas elecciones dejaría
-- tareas apuntando a un sprint que no es el suyo.
--
-- Las tareas quedan sin sprint. NO es pérdida de información: el sprint de una
-- tarea se deriva de su fecha fin, así que al generar el calendario global se
-- vuelve a calcular. Lo que sí se pierde es el sprint fijado a mano de las que
-- lo tuvieran, porque ese sprint deja de existir.
DO $$
DECLARE
  afectadas INT;
  fijadas   INT;
BEGIN
  SELECT count(*) INTO afectadas FROM "Task" WHERE "sprintId" IS NOT NULL;
  SELECT count(*) INTO fijadas FROM "Task" WHERE "sprintPinned" = true;
  RAISE NOTICE 'Tareas que quedan sin sprint: % (de las cuales % lo tenían fijado a mano). Se recalculan al generar el calendario global.', afectadas, fijadas;
END $$;

UPDATE "Task" SET "sprintId" = NULL, "sprintPinned" = false WHERE "sprintId" IS NOT NULL;
DELETE FROM "SprintCapacity";
DELETE FROM "Sprint";

-- DropForeignKey
ALTER TABLE "Sprint" DROP CONSTRAINT IF EXISTS "Sprint_squadId_fkey";

-- DropIndex
DROP INDEX IF EXISTS "Sprint_squadId_year_number_key";
DROP INDEX IF EXISTS "Sprint_squadId_startDate_idx";

-- AlterTable
ALTER TABLE "Sprint" DROP COLUMN "squadId";

-- CreateIndex
CREATE UNIQUE INDEX "Sprint_year_number_key" ON "Sprint"("year", "number");
CREATE INDEX "Sprint_startDate_idx" ON "Sprint"("startDate");
