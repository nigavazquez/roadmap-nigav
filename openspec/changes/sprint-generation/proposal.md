## Why

Los sprints sólo se pueden crear importándolos de Azure DevOps: no hay pantalla ni
operación para darlos de alta. Un squad que planifique directamente en la
aplicación se queda sin ninguno, y sin sprints toda tarea cae en el backlog y la
capacidad no tiene período contra el que medir.

Es el caso que se viene: la base de producción quedó sin sprints y el roadmap del
próximo trimestre se carga a mano.

## What Changes

- Se pueden generar los sprints de un año completo para un squad, con la cadencia
  quincenal del equipo y la numeración por año que ya rige.
- **La generación se alinea con lo que ya hay.** Si el squad tiene sprints
  importados, el primero de la serie generada arranca donde arrancaba esa serie,
  no donde diría el calendario. Sin eso, un squad terminaría con dos numeraciones
  distintas para el mismo año.
- Generar es re-ejecutable: lo que ya existe no se toca ni se pisa.
- El listado de sprints se ve en la pantalla de configuración, con su período, su
  carga y cuáles vinieron de una importación.
- Un sprint se puede eliminar sólo si no tiene trabajo ni capacidad cargada.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `sprint-planning`: hoy define cómo se numeran los sprints y cómo se deriva el de
  una tarea, pero da por sentado que los sprints existen. Se suma de dónde salen:
  que se puedan crear por período, con qué cadencia, y que crearlos no rompa la
  numeración de los que ya estaban.

## Impact

- **Código:** el módulo de sprints pasa a tener servicio y acciones, que hoy sólo
  tiene consultas. La función que renumera se mueve del importador a las funciones
  puras del dominio, para que las dos vías usen la misma.
- **Base de datos:** sin cambios de esquema.
- **Riesgo principal:** que la generación y la importación numeren distinto. Se
  cubre con una prueba que compara las dos para cada sprint de tres años.
