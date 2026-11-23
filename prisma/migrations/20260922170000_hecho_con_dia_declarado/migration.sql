-- El día en que un hecho ocurrió, cuando quien lo registra lo declara.
--
-- Migración escrita a mano, como el resto de la historia de este repo: la
-- migración 20260722000000_enable_rls habilita RLS sobre "_prisma_migrations",
-- y esa tabla no existe en la base sombra que usa `prisma migrate dev`, así que
-- el replay de la historia falla y ese comando no puede generar nada.
--
-- Por qué: hasta acá, la fecha real de una tarea se sellaba con el reloj, lo
-- que supone que el hecho se registra el día que pasa. Eso vale mientras el
-- trabajo nace y muere dentro de la aplicación, y deja de valer cuando una
-- tribu llega desde una planilla con meses de etapas ya cerradas. Con
-- "occurredOn" al lado de "createdAt", una carga tardía se lee como tal en vez
-- de parecer que alguien cambió de opinión hoy.
--
-- REVERSIBILIDAD: total. La columna es opcional y nace en NULL para todo lo ya
-- registrado, que es la verdad: esas entradas ocurrieron cuando se registraron.
-- Un DROP COLUMN devuelve la tabla a su forma anterior sin perder nada más que
-- los días declarados desde este despliegue.
--
-- Lo que NO toca: ninguna otra tabla, ningún índice, ninguna fila existente.

ALTER TABLE "ActivityLog" ADD COLUMN "occurredOn" TIMESTAMP(3);

COMMENT ON COLUMN "ActivityLog"."occurredOn" IS
  'Día en que el hecho realmente ocurrió, cuando se declaró al registrarlo. NULL = ocurrió cuando se registró.';
