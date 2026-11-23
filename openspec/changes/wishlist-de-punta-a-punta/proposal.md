## Why

La demanda del área se junta en una planilla alimentada por un Google Form que
alguien vuelca a mano: 129 filas cargaron el Q3, con identificadores repetidos, la
misma persona escrita de dos formas, y una sola celda de `Estado` que mezcla dónde
está el pedido, para qué trimestre quedó y qué se decidió. Lo más caro no es el
desorden sino lo que la planilla no puede sostener: **20 de los 52 pedidos
priorizados dependen de otra tribu** y nada obliga a mirarlo antes de comprometer
el trimestre; y cuando llega el momento de estimar, cada pedido arranca de cero,
sin que nadie recuerde qué costó lo parecido que ya se hizo.

El intento anterior (`add-demand-intake`) se retiró entero porque estaba construido
contra una hoja que no era la que el negocio usa, y porque terminaba en
"priorizado", justo antes de la pregunta que importa. Este cambio rehace el embudo
completo y llega hasta el final: lo que sale de acá es trabajo planificado con
horas que el equipo estimó.

## What Changes

- **La ronda de carga pasa a ser un objeto con ciclo, por tribu.** Se abre, cualquier
  persona carga pedidos mientras está abierta, y quien conduce la tribu la cierra.
  Cerrada, los pedidos quedan inmutables.
- **El cierre es un candado, no una convención.** Reabrir exige un motivo escrito que
  queda registrado, y sólo puede hacerlo quien conduce la tribu.
- **El formulario de carga tiene todos los campos de la planilla**, incluidos los dos
  que el intento anterior no tenía: el área que pide —distinta de la tribu a la que
  se le pide— y la nota de curación. Quien pide declara impacto y urgencia, como ya
  hace en el Form.
- **El puntaje y la prioridad se derivan** de impacto y urgencia, con la fórmula que
  el negocio ya usa. Nadie los escribe.
- **El Key Result deja de ser obligatorio.** Sólo 32 de las 129 filas nombran uno;
  exigirlo dejaba afuera tres de cada cuatro pedidos. Un pedido sin OKR ni KPI
  declarado entra igual, etiquetado **sin impacto**, y se ordena al final de la cola.
- **Las dependencias se vuelven datos, no notas.** Dependencia a otra tribu y
  dependencia a otro pedido, esta última con validación de ciclos y de
  auto-referencia —la planilla ya tiene un pedido que se declara dependiente de sí
  mismo—. Lo que no es ninguna de las dos (un proveedor externo, un sistema) sigue
  siendo texto, pero separado.
- **Priorizar produce un orden, no baldes.** El sistema propone la secuencia
  respetando las dependencias y quien conduce la ajusta; mover un pedido por encima
  de lo que lo bloquea avisa y pide confirmación.
- **Alta por el servidor MCP con alerta de duplicado.** Si lo que se intenta cargar
  se parece a algo que ya está en la ronda, el servidor **no escribe**: devuelve los
  candidatos y exige confirmación explícita.
- **Estimar deja de arrancar de cero.** Un agente propone el desglose en tareas y
  subtareas leyendo los repositorios, las transcripciones de las reuniones con el
  negocio, la infraestructura y el historial de lo ya hecho en la aplicación. Dice
  en qué se apoyó, y dice también cuándo no encontró nada en vez de inventarlo.
- **La estimación propuesta queda oculta hasta que el equipo cante la suya.** Mostrarla
  antes la convierte en ancla.
- **El equipo valida y estima en sesión, en vivo.** Todos ven avanzar la sesión sin
  recargar. El número del equipo es el que queda; si se aleja demasiado del
  propuesto, el cierre pide el motivo, y esa brecha queda para medir qué tan bien
  estima la máquina.
- **El pedido validado se convierte en trabajo planificado**: fases, tareas y
  subtareas reales, con sus horas y sus dependencias.
- La wishlist pasa a estar **arriba de Roadmaps** en el menú, visible: es lo que
  alimenta el roadmap.

## Capabilities

### New Capabilities

- `demand-funnel`: cómo entra y se ordena la demanda de una tribu — la ronda y su
  ciclo, el candado del cierre y su reapertura justificada, la captura, el puntaje
  derivado, las dependencias entre tribus y entre pedidos, y el orden de
  priorización.
- `estimation-workshop`: cómo un pedido priorizado se convierte en trabajo con horas
  — la propuesta del agente y las fuentes que cita, la reserva de la estimación
  propuesta, la sesión en vivo donde el equipo valida y estima, la justificación de
  la brecha, y el pasaje a trabajo planificado.

> El nombre de la segunda capacidad evita a propósito la palabra "asistida":
> `capacity-planning` ya tiene un requisito llamado **Estimación asistida** que
> significa otra cosa —el factor multiplicador por tipo de trabajo—, y dos cosas
> distintas con el mismo nombre en la fuente de verdad se confunden una sola vez,
> pero se confunden.

### Modified Capabilities

- `access-and-audit`: el requisito de permisos por rol enumera lo que cada rol puede,
  y aparecen dos acciones que no estaban: **cerrar y reabrir una ronda** —de quien
  conduce la tribu, con motivo obligatorio al reabrir— y **votar en una sesión de
  estimación** —del Developer, que hoy sólo tiene tareas, comentarios y adjuntos—.
  Se agrega además el escenario de que un Stakeholder no vota.
- `mcp-server`: el servidor pasa a **avisar antes de crear un duplicado** en vez de
  escribir siempre que la validación pase. Es una promesa nueva sobre su superficie,
  no un detalle de implementación.

**Verificado una por una, y NO se modifican:**

- `task-management` promete estimación manual y consumo derivado. Que las horas
  puedan además venir de una sesión no contradice que se puedan cargar a mano; la
  promesa nueva pertenece a `estimation-workshop`.
- `capacity-planning` no cambia: las horas aterrizan en la tarea y lo que la
  capacidad haga con ellas es asunto suyo. Este diseño **no se apoya** en esa
  capacidad, que quedó inconclusa.
- `sprint-planning`, `kanban-board`, `gantt-timeline` y `project-templates` no
  cambian de comportamiento. El trabajo que nace de una estimación validada es una
  tarea común y corriente, y por eso aparece en el tablero y en la línea de tiempo
  sin que haya que prometer nada nuevo.

> **Deuda que este cambio salda:** hoy `access-and-audit` promete, en su escenario
> «Pedir no es modificar», que un Stakeholder puede dar de alta un pedido en el
> embudo de demanda. El retiro del embudo anterior borró esa acción, así que la
> especificación viva quedó describiendo algo que el código ya no hace. Este cambio
> la vuelve verdadera.

## Impact

- **Base de datos:** ocho tablas nuevas —la ronda, su reapertura, el pedido, la
  dependencia entre pedidos, el trabajo del agente, la tarea propuesta, la sesión de
  estimación con sus votos, y la estimación acordada— con RLS y borrado lógico, como
  exige `access-and-audit`. Ninguna columna existente cambia; la única conexión con
  el trabajo planificado es de salida.
- **Código:** dos módulos nuevos bajo `src/modules/`, la sesión de estimación dentro
  del módulo `estimation` que ya existe, vistas nuevas bajo `src/app/(app)/`, y
  herramientas nuevas en el servidor MCP.
- **Dependencias nuevas:** el SDK de Anthropic, para el agente; y el acceso de sólo
  lectura a GitHub y a Google Drive, que hoy la aplicación no tiene en ninguna forma.
- **Infraestructura:** una cuenta de servicio propia de la aplicación con alcance de
  sólo lectura, y un ajuste en la configuración del proxy para que el canal en vivo
  no quede buferado por la compresión.
- **Costo:** cada corrida del agente se paga por uso. El costo de cada una queda
  guardado con el trabajo, y el gasto tiene techo.
- **Riesgo:** no hay ambiente de pruebas —producción es el ambiente—, así que todo lo
  nuevo nace apagado por bandera y no toca ninguna tabla existente. El agente lee
  repositorios privados: por eso el alcance es de sólo lectura y queda registrado
  qué citó en cada propuesta.
