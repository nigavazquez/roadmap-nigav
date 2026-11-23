## 1. El inventario

- [x] 1.1 `listOrphanWorkFor(userId)` en `src/modules/users/queries.ts`: proyectos
      y roadmaps con `ownerId`, pedidos del embudo con `ownerId`, y `TaskAssignee`
      de tareas cuyo estado no sea `COMPLETED` ni `CANCELLED`. Devuelve también
      los conteos de lo que se resuelve solo (credenciales, capacidad en sprints
      abiertos, membresías).
- [x] 1.2 Que respete el borrado lógico: nada eliminado entra al inventario.
- [x] 1.3 Una huella del inventario —los ids y su versión— para poder detectar
      después que cambió.
- [x] 1.4 Test: una persona con trabajo en cada categoría, y una sin nada.

## 2. La baja

- [x] 2.1 `deactivateUser(id, plan, actorId)` en `src/modules/users/service.ts`,
      en una transacción: reasignaciones, revocación de credenciales, borrado de
      `SprintCapacity` de sprints abiertos, baja de membresías, y recién al final
      `isActive: false`.
- [x] 2.2 Rechazar el plan si la huella del inventario no coincide con el estado
      actual, con un error que la interfaz pueda distinguir de los demás.
- [x] 2.3 Un solo `logActivity` de la baja, con el resumen de lo que se movió.
      Revisar que el formato entre en `src/lib/activity-format.ts`.
- [x] 2.4 Dejar `setUserActive` sólo para la reactivación, o partirlo en dos
      funciones con nombres que digan cuál es cuál.
- [x] 2.5 Tests: la transacción no deja nada a medias; el historial no se toca;
      los sprints cerrados no se tocan.

## 3. La pantalla

- [x] 3.1 En `src/components/admin/user-row-controls.tsx`, desactivar abre un
      diálogo con el inventario; si no hay nada que resolver, se aplica derecho.
- [x] 3.2 Un selector por ítem, con "sin responsable" como opción explícita, y una
      acción para asignar todo a la misma persona sin que sea el camino por
      defecto.
- [x] 3.3 Mostrar cuánto se le está cargando a cada destinatario, para que
      repartir mal se vea.
- [x] 3.4 Listar aparte, sin selector, lo que se resuelve solo.
- [x] 3.5 Que el diálogo se pueda recorrer con teclado y que el foco vuelva al
      interruptor al cerrar.

## 4. Cierre

- [x] 4.1 Una consulta suelta que liste el trabajo huérfano que dejaron las bajas
      anteriores, en `docs/`. No se limpia acá, pero hay que saber cuánto es.
- [x] 4.2 Actualizar `docs/MANUAL_USUARIO.md` con qué pasa al dar de baja.
- [x] 4.3 Correr `npm run lint`, los tests y
      `openspec validate --specs --strict`.
