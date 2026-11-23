-- Convierte TaskDependency en TaskRelation: una relación funcional tipada entre
-- tareas, separada de la jerarquía padre-hijo (patrón de OpenProject).
--
-- Se hace con RENAME en vez de DROP + CREATE para no perder las filas que
-- pueda haber en producción. La tabla no la usa todavía ninguna pantalla, pero
-- eso no es motivo para descartar datos.

-- CreateEnum
CREATE TYPE "TaskRelationKind" AS ENUM ('RELATES', 'PRECEDES', 'BLOCKS', 'DUPLICATES', 'REQUIRES');

-- RenameTable
ALTER TABLE "TaskDependency" RENAME TO "TaskRelation";

-- Los índices y constraints heredan el nombre viejo: se renombran para que
-- coincidan con lo que espera Prisma.
ALTER TABLE "TaskRelation" RENAME CONSTRAINT "TaskDependency_pkey" TO "TaskRelation_pkey";
ALTER TABLE "TaskRelation" RENAME CONSTRAINT "TaskDependency_taskId_fkey" TO "TaskRelation_taskId_fkey";
ALTER TABLE "TaskRelation" RENAME CONSTRAINT "TaskDependency_dependsOnId_fkey" TO "TaskRelation_dependsOnId_fkey";
ALTER INDEX "TaskDependency_dependsOnId_idx" RENAME TO "TaskRelation_dependsOnId_idx";

-- AlterTable
ALTER TABLE "TaskRelation" ADD COLUMN "kind" "TaskRelationKind" NOT NULL DEFAULT 'PRECEDES',
ADD COLUMN "lagDays" INTEGER NOT NULL DEFAULT 0;

-- La unicidad ahora incluye el tipo: dos tareas pueden estar relacionadas y,
-- además, una preceder a la otra.
DROP INDEX "TaskDependency_taskId_dependsOnId_key";
CREATE UNIQUE INDEX "TaskRelation_taskId_dependsOnId_kind_key" ON "TaskRelation"("taskId", "dependsOnId", "kind");
