-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "actualEnd" TIMESTAMP(3),
ADD COLUMN     "actualStart" TIMESTAMP(3);

-- Backfill: para lo ya completado, `completedAt` es la mejor referencia de
-- cuándo terminó. El inicio real no se puede reconstruir —no hay historial de
-- cambios de estado— así que queda vacío y se llenará en los próximos ciclos.
UPDATE "Task" SET "actualEnd" = "completedAt" WHERE "completedAt" IS NOT NULL;
