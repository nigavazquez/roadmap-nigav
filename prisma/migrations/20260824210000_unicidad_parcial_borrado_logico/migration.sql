-- Unicidad que no cuenta lo eliminado.
--
-- Antes: una fila marcada como eliminada seguía ocupando su nombre. No aparecía
-- en ninguna pantalla y a la vez impedía crear otra igual: "no lo veo, pero me
-- dice que ya existe", sin forma de salir desde la interfaz. Se reprodujo en
-- producción con un squad y después con un roadmap.
--
-- Sólo se tocan las restricciones que representan una IDENTIDAD que escribe una
-- persona. Las de reconciliación de importaciones —(externalSource, externalId)
-- en Project, Phase, Task y WishlistItem— quedan intactas a propósito: ahí la
-- restricción existe para que el importador encuentre lo que ya cargó, y el que
-- cambia es el importador, que ahora mira también lo eliminado.
--
-- El correo de una persona tampoco se libera: ver el comentario en el esquema.

-- Guarda: la forma nueva es más permisiva que la vieja, así que no puede haber
-- datos que la rechacen. Lo que sí importa es avisar qué identidades estaban
-- bloqueadas por una fila eliminada, porque quedan liberadas acá.
DO $$
DECLARE liberadas INT;
BEGIN
  SELECT count(*) INTO liberadas FROM (
    SELECT 1 FROM "Squad" a JOIN "Squad" b
      ON a.name = b.name AND a."deletedAt" IS NOT NULL AND b."deletedAt" IS NULL
    UNION ALL
    SELECT 1 FROM "Category" a JOIN "Category" b
      ON a.name = b.name AND a."deletedAt" IS NOT NULL AND b."deletedAt" IS NULL
    UNION ALL
    SELECT 1 FROM "Roadmap" a JOIN "Roadmap" b
      ON a."squadId" = b."squadId" AND a.year = b.year AND a.quarter = b.quarter
     AND a."deletedAt" IS NOT NULL AND b."deletedAt" IS NULL
  ) x;
  RAISE NOTICE 'Identidades que estaban ocupadas por una fila eliminada: %', liberadas;
END $$;

-- Squad.name
DROP INDEX IF EXISTS "Squad_name_key";
CREATE UNIQUE INDEX "Squad_name_vigente_key"
  ON "Squad" (name) WHERE "deletedAt" IS NULL;

-- Category.name
DROP INDEX IF EXISTS "Category_name_key";
CREATE UNIQUE INDEX "Category_name_vigente_key"
  ON "Category" (name) WHERE "deletedAt" IS NULL;

-- Roadmap (squadId, year, quarter)
DROP INDEX IF EXISTS "Roadmap_squadId_year_quarter_key";
CREATE UNIQUE INDEX "Roadmap_periodo_vigente_key"
  ON "Roadmap" ("squadId", year, quarter) WHERE "deletedAt" IS NULL;
CREATE INDEX IF NOT EXISTS "Roadmap_squadId_year_quarter_idx"
  ON "Roadmap" ("squadId", year, quarter);

-- KeyResult (scope, objectiveNo, krNo, year, quarter)
-- Van dos índices y no uno porque `quarter` admite NULL: el Key Result anual no
-- tiene trimestre. En un índice único de Postgres dos NULL nunca chocan, así
-- que la restricción original ya dejaba convivir dos anuales con el mismo
-- código —un agujero que estaba desde que se creó la tabla—. Separar el caso
-- anual lo cierra, y evita normalizar el NULL con un cast, que Postgres rechaza
-- en un índice por no ser inmutable.
DROP INDEX IF EXISTS "KeyResult_scope_objectiveNo_krNo_year_quarter_key";
CREATE UNIQUE INDEX "KeyResult_codigo_vigente_key"
  ON "KeyResult" (scope, "objectiveNo", "krNo", year, quarter)
  WHERE "deletedAt" IS NULL AND quarter IS NOT NULL;
CREATE UNIQUE INDEX "KeyResult_codigo_anual_vigente_key"
  ON "KeyResult" (scope, "objectiveNo", "krNo", year)
  WHERE "deletedAt" IS NULL AND quarter IS NULL;
CREATE INDEX IF NOT EXISTS "KeyResult_scope_objectiveNo_krNo_year_quarter_idx"
  ON "KeyResult" (scope, "objectiveNo", "krNo", year, quarter);
