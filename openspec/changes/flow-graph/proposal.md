## Why

El Gantt es la vista correcta para un equipo que avanza en línea —Product, con
sus cuarenta y siete etapas en orden— y la incorrecta para uno que paraleliza.
Plataforma hoy corre siete u ocho proyectos a la vez, y en el Gantt eso es una
pila de barras superpuestas: para saber cuántas cosas estaban abiertas en un
sprint hay que contarlas a ojo, y nada dice si ese paralelismo es real o si son
las mismas tres personas alternando entre ocho frentes.

La banda de trabajo simultáneo del Gantt cuenta tareas, no proyectos, y no las
pone contra la gente que las sostiene.

Y en Plataforma el que construye cada vez menos es una persona: es un agente que
arranca un ticket, abre un PR y lo cierra, operado por alguien que sostiene
varios a la vez. Ahí la unidad de paralelismo es la sesión y no la persona, el
ciclo se mide en horas y no en sprints, y lo que se agota es el tiempo humano de
mirar —aprobar un plan, revisar un PR—. Ninguna vista de Roadmap IT mide eso, aunque el
dato ya está: cualquier agente que opere por el servidor MCP deja las
transiciones de estado y su bitácora.

## What Changes

- **Una vista nueva, Flow, al lado del Gantt y sin reemplazarlo, con tres lentes.**
- **Mapa, la principal.** Cada proyecto como el grafo de sus tareas: fases como
  carriles, olas de dependencia como columnas, precedencias como aristas, y
  encima el estado de cada tarea y de su agente. Muestra la frontera —lo listo
  que nadie tomó—, el camino crítico de lo que falta y las precedencias
  violadas. Sin proyecto elegido, el portafolio: cada proyecto con su avance y
  sus agentes. El mapa también va en la página de cada proyecto.
- **Lente de agentes.** Cada ticket es una rama que sale de `main`
  cuando pasa a en curso y vuelve cuando cierra, con el tiempo continuo y lo más
  nuevo arriba. La rama se pinta por etapa —construyendo, esperando revisión,
  bloqueado— y las entradas de la bitácora son pulsos sobre ella. Mide tickets en
  vuelo por operador (palanca, no dispersión), cola de revisión y su espera más
  vieja, ciclo mediano, parte del ciclo que se va esperando a una persona,
  retrabajo por rebote de revisión y sesiones colgadas.
- **No depende del orquestador.** Lee transiciones de estado y bitácora, que es
  lo que deja cualquier agente que opere por el MCP de Roadmap IT; el ciclo
  `platform-flow` ya las produce. Un ticket que se movió sin bitácora se marca
  como movido a mano.
- **Lente de proyectos.** Cada proyecto
  es una rama que se abre del roadmap cuando arranca y se une cuando cierra, con
  el tiempo corriendo hacia abajo, sprint por sprint. El ancho del grafo en cada
  fila es el paralelismo.
- **Paralelismo contra gente.** Por sprint: ramas abiertas, tareas cerradas,
  personas activas y en cuántas ramas trabaja cada una. Más de una y media rama
  por persona se señala: es alternar, no paralelizar.
- **Lo abierto y vencido se ve distinto de lo planificado.** La rama sigue hasta
  hoy, y el tramo que pasó su fin comprometido va en rojo.
- **Dependencias si las hay.** Las declaradas entre proyectos y las que se
  desprenden de tareas `PRECEDES` entre proyectos distintos. Se marcan las
  violadas. La vista no las necesita para decir algo, porque Plataforma casi no
  las carga.

## Impact

- `gantt-timeline`: requisitos nuevos para las dos lentes de la vista de ramas.
- Código: `src/modules/flow/` (`agentic.ts` y `layout.ts`, puros, y la consulta),
  `src/components/flow/`,
  `src/app/(app)/flow/`, entrada en la navegación.
- Sin migración: usa `ProjectDependency`, `TaskRelation` y las fechas que ya
  existen.
- `scripts/seed-flow-demo.ts` carga datos de demostración y se niega a correr
  fuera de localhost.
