-- CreateEnum
CREATE TYPE "AdHocStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'DONE', 'CANCELLED');

-- CreateTable
CREATE TABLE "AdHocRequest" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "requestedBy" TEXT,
    "projectId" TEXT,
    "ownerId" TEXT,
    "priority" "Priority" NOT NULL DEFAULT 'HIGH',
    "status" "AdHocStatus" NOT NULL DEFAULT 'PENDING',
    "impact" TEXT,
    "estimatedHours" DECIMAL(8,2),
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dueDate" TIMESTAMP(3),
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "AdHocRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AdHocRequest_projectId_idx" ON "AdHocRequest"("projectId");

-- CreateIndex
CREATE INDEX "AdHocRequest_status_idx" ON "AdHocRequest"("status");

-- AddForeignKey
ALTER TABLE "AdHocRequest" ADD CONSTRAINT "AdHocRequest_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;
