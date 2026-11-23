## Why

Cada squad tenía su propio calendario de sprints, y los seis calendarios eran el
mismo: mismas fechas, mismos números, generados por la misma función. Seis filas
para decir una sola cosa —cuándo empieza y termina el Sprint 17 de 2026—, que es
una decisión del área, no de cada squad.

Lo redundante no es sólo el almacenamiento. Al ser calendarios distintos, el
"Sprint 17" de un squad y el de otro son entidades sin relación: no se puede
preguntar qué pasa en el Sprint 17 sin recorrer squad por squad, y la capacidad
de un período se agrega sobre un sprint que sólo existe para un squad. Que dos
equipos compartan un sprint es exactamente lo que hace útil mirarlo.

## What Changes

- **El sprint pasa a ser del área.** Deja de colgar de un squad: se identifica
  por año y número, y esa combinación es única en todo el sistema.
- **La generación es por año, no por año y squad.** Se genera una vez el
  calendario y lo usan todos los squads.
- **Desaparece la regla "los sprints no cruzan squads".** Que la tarea de un
  squad caiga en el mismo sprint que la de otro deja de ser un error y pasa a ser
  el comportamiento buscado.
- **El acotamiento por squad se mueve de los sprints a las tareas.** Donde antes
  se filtraba "sprints de mi squad", ahora se filtra "tareas de mi squad dentro
  de este sprint". La capacidad de un squad sigue siendo la suya; lo que cambia
  es sobre qué se filtra.
- **La configuración deja de pedir un squad para generar.** Se elige el año y
  listo.

## Capabilities

### Modified Capabilities

- `sprint-planning`: la unicidad del sprint, su generación y el alcance de la
  derivación dejan de estar acotados por squad.

### Removed Capabilities

Ninguna. `capacity-planning` sigue prometiendo lo mismo —la capacidad y la
cobertura de un squad son las suyas—; cambia cómo se lo consigue, no lo que
promete.

## Impact

- **Base de datos:** `Sprint.squadId` se elimina junto con su clave foránea y sus
  índices. La unicidad pasa de `(squadId, year, number)` a `(year, number)`.
- **Datos:** la migración **borra todos los sprints existentes y sus capacidades
  cargadas**, y deja en backlog las tareas que colgaban de ellos. No hay forma de
  fusionar seis calendarios en uno sin decidir arbitrariamente cuál gana, y las
  tareas conservan su fecha fin, que es de donde sale el sprint. Al regenerar el
  año, cada tarea vuelve a caer donde corresponde. La migración informa cuántas
  tareas quedan sin sprint antes de borrar.
- **Riesgo:** las capacidades cargadas por sprint se pierden y hay que volver a
  cargarlas. En producción hoy no hay ninguna.
