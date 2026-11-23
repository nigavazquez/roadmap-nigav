## Why

El servidor MCP escribe sólo a nivel tarea. Para proyectos y roadmaps hay
lectura y alta, pero no edición: se puede crear un proyecto y después no volver
a tocarlo nunca. Ni la fecha fin planificada, ni el estado, ni el responsable.

`set_task_status` no sirve de sustituto porque recibe el identificador de una
tarea: cerrar un proyecto no es cerrar sus tareas.

Aparece apenas se usa la herramienta para algo real. Un asistente que planifica
puede armar el contenedor y colgar el trabajo, pero no puede mover una fecha
cuando el plan cambia, que es la mitad del trabajo de planificar.

## What Changes

- **`update_project`**: fechas planificadas y reales, estado, prioridad,
  responsable, objetivo, nombre y descripción.
- **`update_roadmap`**: nombre, estado, objetivo y período. Las fechas no se
  mandan —las deriva el período—, así que no se puede declarar un Q4 que
  arranque en junio.
- **`update_phase`**: nombre y descripción. Completa el trío del contenedor;
  para llevarla a otro proyecto ya está `move_phase`.
- Las tres **actualizan parcialmente**: lo que no se manda queda como está. Es
  la misma promesa que ya hace `update_task`, y acá importa más porque el
  proyecto tiene veinte campos y el servicio recibe el formulario entero.

## Capabilities

### Modified Capabilities

- `mcp-server`: la superficie promete "lectura y edición del trabajo", pero la
  edición llegaba sólo hasta la tarea.

## Impact

- **Base de datos:** ninguna migración.
- **Código:** tres herramientas nuevas. Un arreglo en el cálculo del período,
  que se detalla abajo.
- **Riesgo:** que una edición parcial borre lo que no viajó. Es el riesgo
  central y por eso hay una prueba dedicada.

## Un bug que apareció al probar

El rango de un período se armaba en horario UTC y el resto de la aplicación
arma las fechas en horario argentino. Tres horas de diferencia alcanzan para
correr el día: un trimestre que empieza el 1 de julio se guardaba de forma que
al mostrarlo decía **30 de junio**.

Estaba desde que se introdujo el período derivado y se veía en la vista previa
del formulario. Se corrige acá porque `update_roadmap` recalcula el rango, y una
herramienta nueva que reprodujera el error lo habría dejado fijo en más lugares.

Los roadmaps ya guardados con el rango corrido se arreglan al volver a
guardarlos, sin migración: el rango se recalcula del período en cada escritura.
