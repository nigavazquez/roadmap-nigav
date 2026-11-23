-- CreateTable
CREATE TABLE "Squad" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tribes" TEXT[],
    "leadId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Squad_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Squad_name_key" ON "Squad"("name");

-- CreateIndex
CREATE INDEX "Squad_isActive_idx" ON "Squad"("isActive");

-- AlterTable
ALTER TABLE "Roadmap" ADD COLUMN "squadId" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN "squadId" TEXT;

-- CreateIndex
CREATE INDEX "Roadmap_squadId_idx" ON "Roadmap"("squadId");

-- AddForeignKey
ALTER TABLE "Squad" ADD CONSTRAINT "Squad_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Roadmap" ADD CONSTRAINT "Roadmap_squadId_fkey" FOREIGN KEY ("squadId") REFERENCES "Squad"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_squadId_fkey" FOREIGN KEY ("squadId") REFERENCES "Squad"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Enable RLS en la tabla nueva (consistencia con el resto del esquema; cierra el aviso de Supabase).
ALTER TABLE "Squad" ENABLE ROW LEVEL SECURITY;

-- Backfill: crear el squad actual y enlazar los roadmaps existentes.
INSERT INTO "Squad" ("id", "name", "tribes", "isActive", "createdAt", "updatedAt")
VALUES (gen_random_uuid()::text, 'Infraestructura IT', ARRAY['Platforms'], true, now(), now())
ON CONFLICT ("name") DO NOTHING;

UPDATE "Roadmap" r
SET "squadId" = s."id"
FROM "Squad" s
WHERE s."name" = 'Infraestructura IT'
  AND r."squadId" IS NULL;
