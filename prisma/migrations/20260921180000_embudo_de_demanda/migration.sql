-- Embudo de demanda: la ronda de carga de una tribu, sus pedidos, y la
-- estimación asistida que los convierte en trabajo.
--
-- Migración escrita a mano, como el resto de la historia de este repo: la
-- migración 20260722000000_enable_rls habilita RLS sobre "_prisma_migrations",
-- y esa tabla no existe en la base sombra que usa `prisma migrate dev`, así que
-- el replay de la historia falla y ese comando no puede generar nada. El SQL de
-- abajo sale de `prisma migrate diff --from-empty --to-schema`, recortado a lo
-- que este cambio agrega.
--
-- Es **aditiva**: ninguna columna ni tabla existente cambia. La única atadura
-- con el trabajo planificado es "WishlistItem"."convertedTaskId", que apunta a
-- "Task" y admite nulo, así que el bloque entero se puede retirar sin dejar una
-- referencia colgando.
--
-- Lo que no está acá y va en el paso siguiente: el índice único parcial de "una
-- sola ronda sin cerrar por tribu", que necesita el predicado sobre borrado
-- lógico y por eso se escribe a mano al final del archivo.

-- 1. Las enumeraciones ------------------------------------------------------

-- CreateEnum
CREATE TYPE "RoundStatus" AS ENUM ('CAPTURING', 'PRIORITIZING', 'ESTIMATING', 'CLOSED');

-- CreateEnum
CREATE TYPE "Impact" AS ENUM ('HIGH', 'MEDIUM', 'LOW');

-- CreateEnum
CREATE TYPE "Urgency" AS ENUM ('HIGH', 'MEDIUM', 'LOW');

-- CreateEnum
CREATE TYPE "DemandPriority" AS ENUM ('P1', 'P2', 'P3');

-- CreateEnum
CREATE TYPE "Tshirt" AS ENUM ('S', 'M', 'L', 'XL', 'XXL');

-- CreateEnum
CREATE TYPE "Disposition" AS ENUM ('DUPLICATE', 'DISCARDED');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED');

-- CreateEnum
CREATE TYPE "EstimationMethod" AS ENUM ('POKER', 'CONVENTIONAL');

-- CreateEnum
CREATE TYPE "SessionStatus" AS ENUM ('OPEN', 'REVEALED', 'CLOSED');

-- 2. Las tablas ---------------------------------------------------------------

-- CreateTable
CREATE TABLE "WishlistRound" (
    "id" TEXT NOT NULL,
    "tribe" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "quarter" "Quarter" NOT NULL,
    "status" "RoundStatus" NOT NULL DEFAULT 'CAPTURING',
    "closedAt" TIMESTAMP(3),
    "closedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "WishlistRound_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WishlistRoundReopen" (
    "id" TEXT NOT NULL,
    "roundId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "actorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WishlistRoundReopen_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WishlistItem" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "roundId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "problem" TEXT NOT NULL,
    "outcome" TEXT,
    "okrRef" TEXT,
    "kpiNote" TEXT,
    "requesterArea" TEXT NOT NULL,
    "tribe" TEXT NOT NULL,
    "requestedById" TEXT NOT NULL,
    "ownerId" TEXT,
    "impact" "Impact",
    "urgency" "Urgency",
    "score" INTEGER,
    "priority" "DemandPriority",
    "tshirt" "Tshirt",
    "rank" INTEGER,
    "dependsOnTribes" TEXT[],
    "dependencyNotes" TEXT,
    "techRef" TEXT,
    "disposition" "Disposition",
    "duplicateOfId" TEXT,
    "discardReason" TEXT,
    "convertedTaskId" TEXT,
    "convertedAt" TIMESTAMP(3),
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "WishlistItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WishlistItemDependency" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "dependsOnId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WishlistItemDependency_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EstimationJob" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "status" "JobStatus" NOT NULL DEFAULT 'QUEUED',
    "startedAt" TIMESTAMP(3),
    "heartbeatAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "error" TEXT,
    "model" TEXT,
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "costUsd" DECIMAL(10,4),
    "sourcesUsed" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EstimationJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProposedTask" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "parentId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "rationale" TEXT,
    "workKind" "WorkKind",
    "agentHours" DECIMAL(7,2),
    "sourceRefs" JSONB,
    "orderIndex" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProposedTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EstimationSession" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "method" "EstimationMethod" NOT NULL DEFAULT 'POKER',
    "status" "SessionStatus" NOT NULL DEFAULT 'OPEN',
    "facilitatorId" TEXT,
    "revealedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EstimationSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EstimationVote" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "proposedTaskId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "hours" DECIMAL(7,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EstimationVote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaskEstimate" (
    "id" TEXT NOT NULL,
    "proposedTaskId" TEXT NOT NULL,
    "agreedHours" DECIMAL(7,2) NOT NULL,
    "agentHours" DECIMAL(7,2),
    "gapReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TaskEstimate_pkey" PRIMARY KEY ("id")
);

-- 3. Índices ------------------------------------------------------------------

-- CreateIndex
CREATE INDEX "WishlistRound_tribe_year_quarter_idx" ON "WishlistRound"("tribe", "year", "quarter");

-- CreateIndex
CREATE INDEX "WishlistRound_status_idx" ON "WishlistRound"("status");

-- CreateIndex
CREATE INDEX "WishlistRoundReopen_roundId_idx" ON "WishlistRoundReopen"("roundId");

-- CreateIndex
CREATE UNIQUE INDEX "WishlistItem_code_key" ON "WishlistItem"("code");

-- CreateIndex
CREATE UNIQUE INDEX "WishlistItem_convertedTaskId_key" ON "WishlistItem"("convertedTaskId");

-- CreateIndex
CREATE INDEX "WishlistItem_roundId_idx" ON "WishlistItem"("roundId");

-- CreateIndex
CREATE INDEX "WishlistItem_tribe_idx" ON "WishlistItem"("tribe");

-- CreateIndex
CREATE INDEX "WishlistItem_priority_idx" ON "WishlistItem"("priority");

-- CreateIndex
CREATE INDEX "WishlistItem_rank_idx" ON "WishlistItem"("rank");

-- CreateIndex
CREATE INDEX "WishlistItem_disposition_idx" ON "WishlistItem"("disposition");

-- CreateIndex
CREATE INDEX "WishlistItemDependency_dependsOnId_idx" ON "WishlistItemDependency"("dependsOnId");

-- CreateIndex
CREATE UNIQUE INDEX "WishlistItemDependency_itemId_dependsOnId_key" ON "WishlistItemDependency"("itemId", "dependsOnId");

-- CreateIndex
CREATE INDEX "EstimationJob_status_idx" ON "EstimationJob"("status");

-- CreateIndex
CREATE INDEX "EstimationJob_itemId_idx" ON "EstimationJob"("itemId");

-- CreateIndex
CREATE INDEX "ProposedTask_itemId_idx" ON "ProposedTask"("itemId");

-- CreateIndex
CREATE INDEX "ProposedTask_parentId_idx" ON "ProposedTask"("parentId");

-- CreateIndex
CREATE INDEX "EstimationSession_itemId_idx" ON "EstimationSession"("itemId");

-- CreateIndex
CREATE INDEX "EstimationSession_status_idx" ON "EstimationSession"("status");

-- CreateIndex
CREATE INDEX "EstimationVote_sessionId_idx" ON "EstimationVote"("sessionId");

-- CreateIndex
CREATE UNIQUE INDEX "EstimationVote_sessionId_proposedTaskId_userId_key" ON "EstimationVote"("sessionId", "proposedTaskId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "TaskEstimate_proposedTaskId_key" ON "TaskEstimate"("proposedTaskId");

-- 4. Claves foráneas ----------------------------------------------------------

-- AddForeignKey
ALTER TABLE "WishlistRound" ADD CONSTRAINT "WishlistRound_closedById_fkey" FOREIGN KEY ("closedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WishlistRoundReopen" ADD CONSTRAINT "WishlistRoundReopen_roundId_fkey" FOREIGN KEY ("roundId") REFERENCES "WishlistRound"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WishlistRoundReopen" ADD CONSTRAINT "WishlistRoundReopen_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WishlistItem" ADD CONSTRAINT "WishlistItem_roundId_fkey" FOREIGN KEY ("roundId") REFERENCES "WishlistRound"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WishlistItem" ADD CONSTRAINT "WishlistItem_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WishlistItem" ADD CONSTRAINT "WishlistItem_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WishlistItem" ADD CONSTRAINT "WishlistItem_duplicateOfId_fkey" FOREIGN KEY ("duplicateOfId") REFERENCES "WishlistItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WishlistItem" ADD CONSTRAINT "WishlistItem_convertedTaskId_fkey" FOREIGN KEY ("convertedTaskId") REFERENCES "Task"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WishlistItemDependency" ADD CONSTRAINT "WishlistItemDependency_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "WishlistItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WishlistItemDependency" ADD CONSTRAINT "WishlistItemDependency_dependsOnId_fkey" FOREIGN KEY ("dependsOnId") REFERENCES "WishlistItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EstimationJob" ADD CONSTRAINT "EstimationJob_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "WishlistItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProposedTask" ADD CONSTRAINT "ProposedTask_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "WishlistItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProposedTask" ADD CONSTRAINT "ProposedTask_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "ProposedTask"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EstimationSession" ADD CONSTRAINT "EstimationSession_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "WishlistItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EstimationSession" ADD CONSTRAINT "EstimationSession_facilitatorId_fkey" FOREIGN KEY ("facilitatorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EstimationVote" ADD CONSTRAINT "EstimationVote_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "EstimationSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EstimationVote" ADD CONSTRAINT "EstimationVote_proposedTaskId_fkey" FOREIGN KEY ("proposedTaskId") REFERENCES "ProposedTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EstimationVote" ADD CONSTRAINT "EstimationVote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskEstimate" ADD CONSTRAINT "TaskEstimate_proposedTaskId_fkey" FOREIGN KEY ("proposedTaskId") REFERENCES "ProposedTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- 5. Una sola ronda sin cerrar por tribu ---------------------------------------
--
-- Índice único **parcial**: la restricción vale sobre lo vigente y sin cerrar.
-- Dos rondas cerradas de la misma tribu son la historia normal de un año, y una
-- ronda eliminada lógicamente no debe seguir ocupando el lugar. Mismo criterio
-- que la migración 20260824210000_unicidad_parcial_borrado_logico.

CREATE UNIQUE INDEX "WishlistRound_tribe_abierta_key"
  ON "WishlistRound"("tribe")
  WHERE "deletedAt" IS NULL AND "closedAt" IS NULL;

-- 6. Un pedido no depende de sí mismo -------------------------------------------
--
-- La hoja de la que viene esta demanda tiene una fila que se declara dependiente
-- de sí misma. El servicio ya lo rechaza; esto es la red de abajo, para que no
-- entre por otra puerta —una carga masiva, una corrección a mano—.

ALTER TABLE "WishlistItemDependency"
  ADD CONSTRAINT "WishlistItemDependency_no_auto" CHECK ("itemId" <> "dependsOnId");

-- 7. Un pedido no es duplicado de sí mismo --------------------------------------

ALTER TABLE "WishlistItem"
  ADD CONSTRAINT "WishlistItem_no_auto_duplicado" CHECK ("duplicateOfId" IS NULL OR "duplicateOfId" <> "id");

-- 8. Las horas no son negativas --------------------------------------------------

ALTER TABLE "EstimationVote" ADD CONSTRAINT "EstimationVote_horas_positivas" CHECK ("hours" > 0);
ALTER TABLE "TaskEstimate" ADD CONSTRAINT "TaskEstimate_horas_positivas" CHECK ("agreedHours" > 0);

-- 9. Row Level Security ----------------------------------------------------------
--
-- Lo exige `access-and-audit` para toda tabla nueva. La aplicación se conecta con
-- el dueño de las tablas, así que esto no cambia lo que hoy funciona: cierra el
-- acceso de cualquier rol que no sea el dueño, que es de lo que se trata.

ALTER TABLE "WishlistRound" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "WishlistRoundReopen" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "WishlistItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "WishlistItemDependency" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EstimationJob" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ProposedTask" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EstimationSession" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EstimationVote" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TaskEstimate" ENABLE ROW LEVEL SECURITY;
