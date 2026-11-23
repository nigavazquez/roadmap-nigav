-- Código propio de la tarea y catálogo de etiquetas por squad.
--
-- El problema que cierra: una tarea de esta aplicación no se podía nombrar. El
-- panel dibujaba un número, pero la única fuente era `Task."externalId"`, que
-- escribe el importador de Azure DevOps —y que además es su clave de
-- reconciliación, así que no se puede usar para otra cosa—. Las tareas creadas
-- acá no tenían ninguno: 16 de 83 en la base local, y todas de acá en adelante.
--
-- Se agrega un código propio con la forma `CLAVE-N`. Se congela al asignarlo:
-- mover la tarea de proyecto o renombrar la clave no lo cambia, porque un
-- identificador que se reescribe solo no sirve para copiarlo en un chat.

-- 1. Clave y secuencia del proyecto ------------------------------------------

ALTER TABLE "Project" ADD COLUMN "key" TEXT;
ALTER TABLE "Project" ADD COLUMN "taskSeq" INTEGER NOT NULL DEFAULT 0;

-- 2. Código de la tarea -------------------------------------------------------

ALTER TABLE "Task" ADD COLUMN "code" TEXT;

-- 3. Catálogo de etiquetas ----------------------------------------------------

CREATE TABLE "Tag" (
    "id" TEXT NOT NULL,
    "squadId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Tag_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Tag_squadId_slug_key" ON "Tag"("squadId", "slug");
CREATE INDEX "Tag_squadId_idx" ON "Tag"("squadId");

ALTER TABLE "Tag" ADD CONSTRAINT "Tag_squadId_fkey"
  FOREIGN KEY ("squadId") REFERENCES "Squad"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "TaskTag" (
    "taskId" TEXT NOT NULL,
    "tagId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TaskTag_pkey" PRIMARY KEY ("taskId", "tagId")
);

CREATE INDEX "TaskTag_tagId_idx" ON "TaskTag"("tagId");

ALTER TABLE "TaskTag" ADD CONSTRAINT "TaskTag_taskId_fkey"
  FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TaskTag" ADD CONSTRAINT "TaskTag_tagId_fkey"
  FOREIGN KEY ("tagId") REFERENCES "Tag"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- RLS en toda tabla del esquema, como el resto: el rol que usa la aplicación
-- tiene BYPASSRLS, y sin políticas los demás roles quedan en denegar-todo.
ALTER TABLE "Tag" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TaskTag" ENABLE ROW LEVEL SECURITY;

-- 4. Relleno de claves --------------------------------------------------------
--
-- Va en un bucle y no en un UPDATE con función de ventana porque la resolución
-- de colisión tiene que mirar lo ya asignado: dos proyectos distintos pueden
-- derivar la misma raíz, y el sufijo del segundo puede a su vez chocar con la
-- raíz de un tercero. El bucle es exacto y son decenas de filas.
--
-- Los proyectos eliminados también reciben clave: se pueden restaurar, y una
-- restauración sin clave dejaría a sus tareas sin número.
DO $$
DECLARE
  p RECORD;
  raiz TEXT;
  candidata TEXT;
  n INT;
BEGIN
  FOR p IN SELECT id, name FROM "Project" ORDER BY "createdAt", id LOOP
    -- Sin acentos, sólo alfanuméricos, cuatro caracteres en mayúscula. Espeja a
    -- `projectKeyFromName` en src/lib/task-code.ts: si las dos derivaciones no
    -- coinciden, un proyecto viejo y uno nuevo con el mismo nombre tendrían
    -- prefijos distintos sin motivo.
    raiz := substring(
      upper(regexp_replace(
        translate(
          p.name,
          'áàäâãåéèëêíìïîóòöôõúùüûñçÁÀÄÂÃÅÉÈËÊÍÌÏÎÓÒÖÔÕÚÙÜÛÑÇ',
          'aaaaaaeeeeiiiiooooouuuuncAAAAAAEEEEIIIIOOOOOUUUUNC'
        ),
        '[^A-Za-z0-9]', '', 'g'
      )) FROM 1 FOR 4
    );
    IF raiz IS NULL OR length(raiz) < 2 THEN
      raiz := 'PRJ';
    END IF;

    candidata := raiz;
    n := 1;
    WHILE EXISTS (SELECT 1 FROM "Project" WHERE "key" = candidata) LOOP
      n := n + 1;
      candidata := raiz || n::TEXT;
    END LOOP;

    UPDATE "Project" SET "key" = candidata WHERE id = p.id;
  END LOOP;
END $$;

-- 5. Relleno de códigos -------------------------------------------------------
--
-- En orden de creación dentro de cada proyecto, tareas eliminadas incluidas por
-- el mismo motivo que los proyectos: una tarea restaurada sin código volvería a
-- dejar al equipo sin cómo nombrarla, que es justo lo que este cambio arregla.
UPDATE "Task" t
SET "code" = p."key" || '-' || x.n
FROM (
  SELECT id,
         "projectId",
         row_number() OVER (PARTITION BY "projectId" ORDER BY "createdAt", id) AS n
  FROM "Task"
) x
JOIN "Project" p ON p.id = x."projectId"
WHERE t.id = x.id;

-- El contador queda donde lo dejó el relleno, así que la próxima tarea sigue la
-- serie en vez de repetir un número.
UPDATE "Project" p
SET "taskSeq" = c.n
FROM (SELECT "projectId", count(*)::INT AS n FROM "Task" GROUP BY "projectId") c
WHERE p.id = c."projectId";

-- 6. Unicidad -----------------------------------------------------------------
--
-- Después del relleno, para que valide los datos existentes en vez de aceptar
-- cualquier cosa y fallar en el primer alta.
--
-- La clave es IDENTIDAD que escribe una persona: único parcial, que no cuenta lo
-- eliminado, con el mismo criterio que Squad.name y Category.name. El código de
-- la tarea es único a secas: una tarea borrada conserva su código porque se
-- puede restaurar, y liberarlo dejaría dos tareas con el mismo nombre.
CREATE UNIQUE INDEX "Project_key_vigente_key" ON "Project" ("key") WHERE "deletedAt" IS NULL;
CREATE UNIQUE INDEX "Task_code_key" ON "Task"("code");
