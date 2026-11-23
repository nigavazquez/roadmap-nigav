-- AlterTable
ALTER TABLE "Phase" ADD COLUMN     "externalId" TEXT,
ADD COLUMN     "externalSource" TEXT,
ADD COLUMN     "externalUrl" TEXT;

-- AlterTable
ALTER TABLE "Project" ADD COLUMN     "derivedEnd" TIMESTAMP(3),
ADD COLUMN     "derivedProgress" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "derivedStart" TIMESTAMP(3),
ADD COLUMN     "externalId" TEXT,
ADD COLUMN     "externalSource" TEXT,
ADD COLUMN     "externalUrl" TEXT;

-- AlterTable
ALTER TABLE "Roadmap" ADD COLUMN     "derivedProgress" INTEGER NOT NULL DEFAULT 0,
ALTER COLUMN "progress" DROP NOT NULL,
ALTER COLUMN "progress" DROP DEFAULT;

-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "derivedProgress" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "externalId" TEXT,
ADD COLUMN     "externalSource" TEXT,
ADD COLUMN     "externalUrl" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "isPlaceholder" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE UNIQUE INDEX "Phase_externalSource_externalId_key" ON "Phase"("externalSource", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "Project_externalSource_externalId_key" ON "Project"("externalSource", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "Task_externalSource_externalId_key" ON "Task"("externalSource", "externalId");

-- ============================================================================
-- Backfill
-- ============================================================================

-- `Roadmap.progress` nunca se mantuvo: el avance se calculaba en vivo en
-- queries.ts y la columna quedaba en 0. Ningún valor existente es un override
-- real, así que se limpian todos para que mande `derivedProgress`.
UPDATE "Roadmap" SET "progress" = NULL;

-- Valores derivados a partir de lo que ya hay en la base. Es un cálculo de un
-- solo nivel (los hijos ya traen su propio avance consolidado); el recálculo
-- completo lo hace el dominio en la próxima escritura de cada tarea.
UPDATE "Task" t
SET "derivedProgress" = COALESCE(
  (SELECT ROUND(AVG(c."progress"))::int
     FROM "Task" c
    WHERE c."parentId" = t."id" AND c."deletedAt" IS NULL),
  t."progress");

UPDATE "Project" p
SET "derivedProgress" = COALESCE(
      (SELECT ROUND(AVG(t."progress"))::int
         FROM "Task" t
        WHERE t."projectId" = p."id" AND t."parentId" IS NULL AND t."deletedAt" IS NULL),
      0),
    "derivedStart" = (SELECT MIN(t."startDate") FROM "Task" t
                       WHERE t."projectId" = p."id" AND t."deletedAt" IS NULL),
    "derivedEnd"   = (SELECT MAX(t."dueDate") FROM "Task" t
                       WHERE t."projectId" = p."id" AND t."deletedAt" IS NULL);

UPDATE "Roadmap" r
SET "derivedProgress" = COALESCE(
  (SELECT ROUND(AVG(p."progress"))::int
     FROM "Project" p
    WHERE p."roadmapId" = r."id" AND p."deletedAt" IS NULL),
  0);
