-- `TaskRelation` se quedó sin RLS.
--
-- Salió de renombrar `TaskDependency` (20260819130000_task_typed_relations), y
-- el ENABLE de la migración original quedó apuntando al nombre viejo: al
-- renombrar, Postgres conserva la propiedad sobre la tabla pero la migración
-- que la habilitó ya no la nombra, así que una tabla nueva —que es lo que es,
-- desde el punto de vista del inventario— entró sin la marca.
--
-- Es la regla que la spec de access-and-audit pide para toda tabla nueva.
-- `tests/integration/rls.test.ts` la comprueba ahora sobre el esquema entero,
-- para que la próxima no dependa de que alguien se acuerde.

ALTER TABLE "TaskRelation" ENABLE ROW LEVEL SECURITY;
