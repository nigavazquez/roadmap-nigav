-- Salvaguarda: enlazar cualquier roadmap remanente antes de exigir NOT NULL.
UPDATE "Roadmap" r
SET "squadId" = s."id"
FROM "Squad" s
WHERE s."name" = 'Infraestructura IT' AND r."squadId" IS NULL;

-- DropForeignKey (se recrea abajo con la acción de relación requerida)
ALTER TABLE "Roadmap" DROP CONSTRAINT "Roadmap_squadId_fkey";

-- DropIndex (unique viejo que incluía "area")
DROP INDEX "Roadmap_year_quarter_area_name_key";

-- AlterTable
ALTER TABLE "Roadmap" ALTER COLUMN "squadId" SET NOT NULL;
ALTER TABLE "Roadmap" DROP COLUMN "area";

-- CreateIndex
CREATE UNIQUE INDEX "Roadmap_squadId_year_quarter_key" ON "Roadmap"("squadId", "year", "quarter");

-- AddForeignKey (relación ahora requerida → ON DELETE RESTRICT)
ALTER TABLE "Roadmap" ADD CONSTRAINT "Roadmap_squadId_fkey" FOREIGN KEY ("squadId") REFERENCES "Squad"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
