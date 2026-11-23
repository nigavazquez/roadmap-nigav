## Why

Una fase no se puede mover de proyecto. `updatePhase` cambia el nombre y la
descripción, y `movePhase` reordena dentro del mismo proyecto: no hay nada más,
ni en la aplicación ni en el servidor MCP.

Apareció migrando trabajo real, que es cuando más pasa: una fase con su
descripción escrita quedó bajo el proyecto equivocado y la única salida era
recrearla a mano en el proyecto correcto y borrar la vieja. Eso cambia su
identificador, obliga a reescribir la descripción, y si tuviera tareas las manda
a "Sin fase" antes de borrarla.

## What Changes

- **Una fase se puede mover a otro proyecto del mismo roadmap**, desde la
  aplicación y desde el servidor MCP.
- **Sus tareas se mudan con ella**, incluido todo el subárbol. Es lo que hace
  correcta la operación: una tarea guarda su proyecto **además** de su fase, así
  que mover sólo la fase dejaría tareas apuntando a un proyecto distinto del de
  su propia fase.
- **Los dos proyectos quedan al día**: el de origen pierde esas horas y ese
  avance, el de destino los gana.
- **Sólo dentro del mismo roadmap.** Cruzar de roadmap puede cambiar de squad, y
  entonces el trabajo cambiaría de dueño sin que nadie lo decida. Eso es mover el
  proyecto, no una fase suya.

## Capabilities

### Modified Capabilities

- `task-management`: la jerarquía promete que el trabajo cuelga de una fase y de
  un proyecto, pero no dice nada de corregir esa ubicación cuando está mal.

## Impact

- **Base de datos:** ninguna migración. `Phase.projectId` ya existe; lo que
  faltaba era poder cambiarlo.
- **Código:** una función en el servicio de fases, una herramienta nueva en el
  MCP, y un selector en el diálogo de edición que aparece sólo si el roadmap
  tiene más de un proyecto.
- **Riesgo:** que una fase se mueva por accidente al abrir el diálogo de edición.
  Se acota porque el selector arranca en el proyecto actual y sólo hace algo si
  cambia, y porque la operación queda en la auditoría con el origen y el destino.
