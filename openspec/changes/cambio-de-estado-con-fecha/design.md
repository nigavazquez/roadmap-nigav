## Context

`setTaskStatus` sella las fechas reales con `new Date()`: el inicio la primera
vez que la tarea pasa a EN PROGRESO, el fin al completarla, y de ese tramo
deriva las horas utilizadas por días hábiles. La aplicación muestra esas dos
fechas deshabilitadas, con el cartel de que las sella el cambio de estado, y el
MCP expone `set_task_status` sin ninguna forma de decir cuándo pasó el hecho.

La regla es buena y hay que conservarla: una fecha real que se tipea deja de ser
un hecho y pasa a ser una opinión, y entonces el desvío contra la línea base no
mide nada. El problema no es la regla, es su supuesto implícito —que el hecho se
registra el día que ocurre—, que sólo se cumple si el trabajo nace dentro de
Roadmap IT.

La tribu Product no cumple ese supuesto. Sus 27 proyectos del proceso NPI
vivieron meses en una planilla y llegaron a Roadmap IT con etapas cerradas en agosto y
septiembre. Hoy esas fechas no entran de ninguna manera, y sin ellas los
proyectos migrados muestran todo «sin empezar» aunque tengan medio semestre de
trabajo hecho.

## Goals / Non-Goals

**Goals:**

- Registrar un cambio de estado que ocurrió en el pasado, conservando que la
  fecha real la sella el cambio de estado.
- Que las horas utilizadas se deriven del tramo real, no del tramo aparente.
- Que el historial distinga una carga tardía de una corrección.
- Que el asistente pueda hacerlo por MCP, porque es donde opera la tribu.

**Non-Goals:**

- Hacer editables las fechas reales. No se agrega ningún campo de fecha real a
  ningún formulario.
- Reescribir la fecha real de un cambio ya registrado. Este cambio permite
  declarar cuándo ocurrió lo que se está registrando ahora, no corregir lo que
  se registró antes.
- Recalcular el cronograma a partir del hecho sellado. Es el cambio siguiente y
  se apoya en éste.

## Decisions

### El día del hecho es un parámetro del cambio de estado, no un campo de la tarea

`setTaskStatus` recibe un día opcional —`occurredOn`— y lo usa donde hoy usa el
reloj. La alternativa era exponer `actualStart` y `actualEnd` en `update_task`,
y se descartó: convierte la fecha real en un campo editable y contradice el
requisito que dice que no lo es. Atarla al cambio de estado mantiene la
invariante de que **toda fecha real tiene un hecho detrás**, y el hecho sigue
siendo el mismo que hoy.

### Es un día, no un instante

El parámetro es una fecha `YYYY-MM-DD`, no un timestamp. Nadie recuerda a qué
hora cerró una etapa de tres semanas atrás, y pedir precisión que no existe
invita a inventarla. Se interpreta en la zona del negocio con el mismo criterio
que el resto de las fechas «sólo día» del sistema, para que un cambio declarado
el 7 de septiembre no aparezca el 6 por el desfase horario.

### Las condiciones son del dominio, no del que llama

Tres, y se verifican en el servicio, de modo que valen igual desde el MCP, desde
la aplicación o desde un script:

1. No puede ser futura. Un hecho que todavía no pasó no es un hecho.
2. Al cerrar una tarea que ya tiene inicio real, no puede ser anterior a ese
   inicio. Una tarea no termina antes de empezar.
3. Cuando se declara el arranque de una tarea que ya arrancó, no se toca nada:
   el inicio real se sigue sellando una sola vez, como hoy.

Lo que **no** se valida acá es la precedencia entre tareas: que una sucesora
cierre antes que su predecesora es un conflicto real del plan —lo tiene el
proyecto TENS & EMS migrado— pero es un problema del cronograma, no de esta
operación. Rechazarlo acá impediría registrar la historia tal como pasó, que es
justamente lo que vinimos a poder hacer.

### El historial guarda las dos fechas

La entrada de actividad del cambio de estado ya registra actor, campo y valores.
Se le suma el día del hecho cuando se declaró. Con eso, «esta etapa se cerró el
7 de septiembre» y «alguien registró el 22 de septiembre que se cerró el 7» son
la misma entrada leída completa, y una carga tardía deja de parecer un cambio de
opinión.

### Las horas utilizadas salen del tramo declarado

`workingHoursBetween` ya recibe el inicio y el fin: al recibir fechas reales
pasadas devuelve el tramo verdadero. No hay cambio de fórmula, sí de entrada — y
es la razón por la que el día del hecho tiene que llegar hasta el sellado y no
quedarse en la auditoría.

## Risks / Trade-offs

- **Se puede declarar una fecha pasada falsa** → Es el mismo riesgo que tiene
  cualquier carga manual, acotado por tres cosas: las condiciones del dominio,
  que la operación queda auditada a nombre de quien la hace, y que el historial
  muestra la distancia entre el hecho y su registro. No se mitiga con más
  validación sino con que se vea.

- **Una carga masiva puede sellar decenas de etapas en un rato y disparar mucho
  recálculo hacia arriba** → `recomputeUpwards` ya corre en cada cambio de
  estado; acá el volumen es el de una migración, no el del día a día. Si
  molesta, se acota cargando por proyecto.

- **Tentación de usarlo para corregir** → El parámetro declara cuándo ocurrió lo
  que se registra ahora. Una corrección de algo mal registrado antes sigue sin
  tener camino, y es correcto que lo siga sin tener hasta que alguien lo pida
  con un caso concreto.

- **El MCP escribe fechas pasadas y el formulario no** → Asimetría deliberada, y
  conviene decirla en voz alta: la aplicación es para trabajar hoy, el MCP es
  también para registrar lo que ya pasó. Si la tribu termina pidiendo cargar
  historia desde la pantalla, el lugar no es el formulario de la tarea sino una
  operación explícita de «registrar avance con fecha».

## Migration Plan

El parámetro es opcional y su ausencia reproduce el comportamiento actual, así
que el despliegue no necesita coordinación: lo que ya existe sigue funcionando
igual. Producción es el único ambiente, de modo que la verificación es sobre
datos reales y en este orden:

1. Desplegar con el parámetro disponible y sin usarlo. Nada cambia.
2. Sellar una etapa del proyecto TENS & EMS —el RFQ, que la planilla registra
   cerrado el 2026-09-07— y comprobar que el fin real, las horas utilizadas y el
   historial quedan en esa fecha y no en la de hoy.
3. Recién entonces cargar el resto de las fechas reales de los 27 proyectos.

No hay vuelta atrás que dar: si el paso 2 sale mal, la tarea se reabre —el fin
real se borra, que es el comportamiento que ya existe— y no queda nada sucio.

## Open Questions

- ¿El día del hecho vale también para BLOQUEAR una tarea? `block_task` tiene su
  propio camino y pide motivo; hoy queda afuera, y se puede sumar después si la
  tribu carga bloqueos con retraso.
