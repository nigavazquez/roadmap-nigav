-- Embudo de demanda: catálogo de Key Results e ítems de wishlist.
--
-- Migración escrita a mano, como el resto de la historia de este repo: la
-- migración 20260722000000_enable_rls habilita RLS sobre "_prisma_migrations",
-- y esa tabla no existe en la base sombra que usa `prisma migrate dev`, así que
-- el replay de la historia falla y ese comando no puede generar nada. El SQL de
-- abajo sale de `prisma migrate diff --from-config-datasource --to-schema`.

-- CreateEnum
CREATE TYPE "KrScope" AS ENUM ('EMP', 'OPS', 'PROD', 'SM', 'FIN');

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

-- CreateTable
CREATE TABLE "KeyResult" (
    "id" TEXT NOT NULL,
    "scope" "KrScope" NOT NULL,
    "objectiveNo" INTEGER NOT NULL,
    "objectiveTitle" TEXT NOT NULL,
    "krNo" INTEGER NOT NULL,
    "statement" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "quarter" "Quarter",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "KeyResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WishlistItem" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "system" TEXT,
    "problem" TEXT NOT NULL,
    "outcome" TEXT,
    "kpiNote" TEXT,
    "keyResultId" TEXT NOT NULL,
    "requestedToTribe" TEXT NOT NULL,
    "dependsOnTribes" TEXT[],
    "dependencyNotes" TEXT,
    "requestedById" TEXT NOT NULL,
    "ownerId" TEXT,
    "impact" "Impact",
    "urgency" "Urgency",
    "score" INTEGER,
    "priority" "DemandPriority",
    "tshirt" "Tshirt",
    "plannedYear" INTEGER,
    "plannedQuarter" "Quarter",
    "disposition" "Disposition",
    "duplicateOfId" TEXT,
    "discardReason" TEXT,
    "externalSource" TEXT,
    "externalId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "WishlistItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "KeyResult_year_quarter_idx" ON "KeyResult"("year", "quarter");

-- CreateIndex
CREATE INDEX "KeyResult_scope_idx" ON "KeyResult"("scope");

-- CreateIndex
CREATE UNIQUE INDEX "KeyResult_scope_objectiveNo_krNo_year_quarter_key" ON "KeyResult"("scope", "objectiveNo", "krNo", "year", "quarter");

-- CreateIndex
CREATE INDEX "WishlistItem_requestedToTribe_idx" ON "WishlistItem"("requestedToTribe");

-- CreateIndex
CREATE INDEX "WishlistItem_priority_idx" ON "WishlistItem"("priority");

-- CreateIndex
CREATE INDEX "WishlistItem_plannedYear_plannedQuarter_idx" ON "WishlistItem"("plannedYear", "plannedQuarter");

-- CreateIndex
CREATE INDEX "WishlistItem_keyResultId_idx" ON "WishlistItem"("keyResultId");

-- CreateIndex
CREATE INDEX "WishlistItem_disposition_idx" ON "WishlistItem"("disposition");

-- CreateIndex
CREATE UNIQUE INDEX "WishlistItem_externalSource_externalId_key" ON "WishlistItem"("externalSource", "externalId");

-- AddForeignKey
ALTER TABLE "WishlistItem" ADD CONSTRAINT "WishlistItem_keyResultId_fkey" FOREIGN KEY ("keyResultId") REFERENCES "KeyResult"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WishlistItem" ADD CONSTRAINT "WishlistItem_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WishlistItem" ADD CONSTRAINT "WishlistItem_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WishlistItem" ADD CONSTRAINT "WishlistItem_duplicateOfId_fkey" FOREIGN KEY ("duplicateOfId") REFERENCES "WishlistItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Row Level Security. `access-and-audit` exige que la misma migración que crea
-- una tabla la habilite.
ALTER TABLE "KeyResult" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "WishlistItem" ENABLE ROW LEVEL SECURITY;
