-- Baja del embudo de demanda: se retira la wishlist entera.
--
-- Migración escrita a mano, como el resto de la historia de este repo: la
-- migración 20260722000000_enable_rls habilita RLS sobre "_prisma_migrations",
-- y esa tabla no existe en la base sombra que usa `prisma migrate dev`, así que
-- el replay de la historia falla y ese comando no puede generar nada.
--
-- Por qué se baja en vez de corregirse: el embudo se construyó contra los
-- supuestos de una planilla que resultó no ser la que el negocio usa. La hoja
-- real captura por Google Form, el que pide propone impacto y urgencia, el
-- estado mezcla el trimestre con la decisión, y sólo 32 de sus 129 filas
-- nombran un Key Result. El feature se rehace desde cero contra esa hoja, y se
-- retira éste para que no queden dos modelos del mismo proceso.
--
-- REVERSIBILIDAD: no la hay. Lo que hubiera cargado en "WishlistItem" y
-- "KeyResult" se pierde con el DROP, incluido lo borrado lógicamente. Es la
-- decisión tomada al pedir el rebuild.
--
-- Lo que NO toca: ninguna otra tabla. El embudo nació aislado a propósito —sin
-- relación con Project, Task, Sprint, Phase ni Roadmap— así que bajarlo no
-- deja una sola referencia colgando en el trabajo planificado.

-- 1. Las tablas. "WishlistItem" primero: apunta a "KeyResult" y a sí misma ----

DROP TABLE IF EXISTS "WishlistItem";
DROP TABLE IF EXISTS "KeyResult";

-- 2. Las enumeraciones que sólo ellas usaban --------------------------------
--
-- "Quarter" no está en esta lista: la comparten los sprints y el roadmap.

DROP TYPE IF EXISTS "Disposition";
DROP TYPE IF EXISTS "Tshirt";
DROP TYPE IF EXISTS "DemandPriority";
DROP TYPE IF EXISTS "Urgency";
DROP TYPE IF EXISTS "Impact";
DROP TYPE IF EXISTS "KrScope";
