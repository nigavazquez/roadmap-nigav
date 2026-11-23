-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "baselineEnd" TIMESTAMP(3),
ADD COLUMN     "baselineStart" TIMESTAMP(3);

-- Backfill: las tareas que ya tienen plan lo toman como su línea base. Es la
-- mejor aproximación disponible —no hay historial de fechas— y a partir de acá
-- cualquier replanificación queda medida contra esto.
UPDATE "Task"
SET "baselineStart" = "startDate",
    "baselineEnd"   = "dueDate"
WHERE "dueDate" IS NOT NULL;
