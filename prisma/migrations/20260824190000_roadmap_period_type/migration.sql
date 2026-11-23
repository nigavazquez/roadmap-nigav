-- Granularidad del período de un roadmap: trimestral, semestral o anual.
--
-- Migración escrita a mano, como el resto de la historia del repo.
-- Las fechas pasan a derivarse de (año, trimestre, granularidad): un roadmap
-- declarado Q3 que arrancaba en junio fue un bug real, y calcularlas es la
-- única forma de que no vuelva.

-- CreateEnum
CREATE TYPE "PeriodType" AS ENUM ('QUARTER', 'HALF', 'YEAR');

-- AlterTable
ALTER TABLE "Roadmap" ADD COLUMN     "periodType" "PeriodType" NOT NULL DEFAULT 'QUARTER';

