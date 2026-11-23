-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "sprintPinned" BOOLEAN NOT NULL DEFAULT false;

-- Lo que ya tenía sprint vino del IterationPath de ADO, que fue una decisión
-- explícita de alguien: queda pineado para que las fechas no la sobreescriban.
-- 6 de esas 107 discrepan de su propia fecha fin, y esa discrepancia hay que
-- conservarla, no "corregirla" en silencio.
UPDATE "Task" SET "sprintPinned" = true WHERE "sprintId" IS NOT NULL;

-- Backfill del resto: el sprint sale de la fecha fin, que es donde la tarea se
-- compromete a aterrizar. Sólo alcanza a 1 tarea, y conviene saber por qué: de
-- las 81 sin sprint, 46 son del squad Infraestructura IT, que no tiene sprints
-- cargados, y las 34 de Platform no tienen fecha fin. De ahí el join por squad:
-- sin él, una tarea de Infra caería en un sprint de Platform sólo porque las
-- fechas se solapan.
--
-- O sea que el valor de derivar no está en el backfill sino de acá en adelante:
-- toda tarea con fecha fin queda en su sprint sin que nadie lo mantenga.
UPDATE "Task" t
SET "sprintId" = s.id
FROM "Sprint" s, "Project" p, "Roadmap" r
WHERE t."sprintId" IS NULL
  AND t."dueDate" IS NOT NULL
  AND t."projectId" = p.id
  AND p."roadmapId" = r.id
  AND s."squadId" = r."squadId"
  AND t."dueDate"::date BETWEEN s."startDate"::date AND s."endDate"::date;
