-- CreateEnum
CREATE TYPE "WorkKind" AS ENUM ('BUILD', 'INTEGRATION', 'INFRA', 'GOVERNANCE', 'DISCOVERY', 'TECH_DEBT', 'OTHER');

-- AlterTable
ALTER TABLE "Phase" ADD COLUMN     "derivedEstimatedHours" DECIMAL(10,2),
ADD COLUMN     "derivedSpentHours" DECIMAL(10,2),
ADD COLUMN     "estimatedCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "taskCount" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Project" ADD COLUMN     "derivedEstimatedHours" DECIMAL(10,2),
ADD COLUMN     "derivedSpentHours" DECIMAL(10,2);

-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "derivedEstimatedHours" DECIMAL(10,2),
ADD COLUMN     "sprintId" TEXT,
ADD COLUMN     "workKind" "WorkKind";

-- CreateTable
CREATE TABLE "Sprint" (
    "id" TEXT NOT NULL,
    "squadId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "externalSource" TEXT,
    "externalId" TEXT,
    "externalUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Sprint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SprintCapacity" (
    "id" TEXT NOT NULL,
    "sprintId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "availableHours" DECIMAL(6,2) NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SprintCapacity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EstimationFactor" (
    "id" TEXT NOT NULL,
    "workKind" "WorkKind" NOT NULL,
    "factor" DECIMAL(4,2) NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EstimationFactor_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Sprint_squadId_startDate_idx" ON "Sprint"("squadId", "startDate");

-- CreateIndex
CREATE UNIQUE INDEX "Sprint_squadId_name_key" ON "Sprint"("squadId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Sprint_externalSource_externalId_key" ON "Sprint"("externalSource", "externalId");

-- CreateIndex
CREATE INDEX "SprintCapacity_userId_idx" ON "SprintCapacity"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "SprintCapacity_sprintId_userId_key" ON "SprintCapacity"("sprintId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "EstimationFactor_workKind_key" ON "EstimationFactor"("workKind");

-- CreateIndex
CREATE INDEX "Task_sprintId_idx" ON "Task"("sprintId");

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_sprintId_fkey" FOREIGN KEY ("sprintId") REFERENCES "Sprint"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Sprint" ADD CONSTRAINT "Sprint_squadId_fkey" FOREIGN KEY ("squadId") REFERENCES "Squad"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SprintCapacity" ADD CONSTRAINT "SprintCapacity_sprintId_fkey" FOREIGN KEY ("sprintId") REFERENCES "Sprint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SprintCapacity" ADD CONSTRAINT "SprintCapacity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ============================================================================
-- Row Level Security
-- ============================================================================
-- Todas las tablas del esquema tienen RLS habilitada sin políticas: el acceso
-- va por el rol de la aplicación (que hace BYPASSRLS) y la autorización real
-- vive en src/lib/rbac. Las tablas nuevas siguen la misma convención.

ALTER TABLE "Sprint" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SprintCapacity" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EstimationFactor" ENABLE ROW LEVEL SECURITY;
