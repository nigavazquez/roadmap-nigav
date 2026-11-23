## Why

Cuando alguien se va de la empresa se lo desactiva, y eso hace bastante: no puede
entrar, sale de los selectores de responsable y sale del cálculo de capacidad.
Pero el trabajo que tenía encima no se mueve. Sigue siendo dueño de sus proyectos
y sus roadmaps, sigue figurando como responsable de sus tareas abiertas, y sus
credenciales del servidor MCP siguen sirviendo.

El resultado es que la baja parece completa y no lo es. Quien la hace no se entera
de lo que dejó colgando, porque no hay nada que se lo diga: la persona desaparece
de las listas donde se elige gente y queda en las fichas donde ya estaba. Se
descubre semanas después, cuando alguien pregunta por qué un proyecto tiene de
responsable a alguien que no trabaja más acá.

## What Changes

- Desactivar a una persona deja de ser una operación silenciosa: antes de
  confirmar, el sistema **enumera el trabajo que quedaría sin dueño** y pide
  resolverlo.
- Lo que se puede reasignar en ese mismo paso: los proyectos y roadmaps de los
  que es dueño, los pedidos del embudo a su nombre, los bloqueos abiertos y KPIs
  a su cargo, y sus tareas sin terminar. Cada cosa se pasa a otra persona o se
  deja explícitamente sin responsable.
  - `Blocker.ownerId` y `Kpi.ownerId` guardan personas sin ser claves foráneas.
    Entran igual: que la base no lo declare no los hace menos huérfanos.
- Lo que se resuelve solo, sin preguntar, porque no es una decisión:
  - Sus **credenciales del servidor MCP** se revocan.
  - Su **capacidad declarada** en sprints que no terminaron se elimina: quien no
    está no tiene horas disponibles.
  - Sus **membresías de proyecto** se dan de baja.
- Lo que **no** se toca: comentarios, bitácora e historial quedan a su nombre.
  Reasignar el trabajo no es reescribir quién lo hizo.
- Reactivar a alguien no le devuelve nada de lo que se reasignó. Vuelve con las
  manos vacías, y se le asigna trabajo como a cualquiera.
- El resumen de lo que se movió queda en la auditoría, como un solo evento de
  baja y no como veinte cambios sueltos.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `access-and-audit`: requisito nuevo sobre qué pasa con el trabajo de una
  persona que se da de baja, y qué se revoca sin preguntar. El borrado lógico no
  cambia: la baja de una persona es otra operación y sigue siendo `isActive`.

## Impact

- `src/modules/users/`: `setUserActive` pasa a recibir el plan de reasignación;
  hace falta una consulta nueva que arme el inventario de lo que queda huérfano.
- `src/components/admin/user-row-controls.tsx`: el interruptor de activación pasa
  a abrir un diálogo cuando la persona tiene trabajo encima.
- Modelos que se leen para el inventario: `Project.ownerId`, `Roadmap.ownerId`,
  `WishlistItem.ownerId`, `TaskAssignee`, `SprintCapacity`, `ProjectMember`,
  `McpCredential`.
- No toca el esquema.
