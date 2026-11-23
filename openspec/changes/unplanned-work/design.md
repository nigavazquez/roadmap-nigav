## Context

El área tiene tres puertas de entrada —wishlist, pedidos urgentes, y los bugs que
todavía no existen— y ninguna desemboca en trabajo. La wishlist termina en
"priorizado", el pedido urgente termina en un acta, y el bug no tiene dónde
terminar.

Lo que sigue es cómo se construye la desembocadura una sola vez, y cómo se
reconoce después lo que entró por ahí.

## Goals / Non-Goals

**Goals**

- Que un pedido, un bug o un ítem priorizado se conviertan en trabajo sin perder
  de dónde salieron.
- Que se pueda responder, para un período, qué proporción del trabajo no estaba
  planificada.
- Que la marca de no planificado no dependa de que alguien se acuerde.

**Non-Goals**

- Tocar el cálculo de capacidad. Ver el alcance de la propuesta.
- Reemplazar el registro de pedidos urgentes. Sigue siendo la puerta; lo que
  cambia es que ahora tiene salida.
- Distinguir grados de "no planificado" —lo que se agregó por acuerdo y lo que se
  coló—. Si hiciera falta, el vínculo con el pedido ya lo permite deducir.

## Decisions

### La marca se deriva de un momento, no se tipea

`Roadmap` gana `committedAt`: el instante en que el plan dejó de ser un borrador.
Se sella al salir de `DRAFT` y no se vuelve a escribir.

A partir de ahí, un proyecto, una fase o una tarea **no estaba planificada** si se
creó después del `committedAt` de su roadmap. Los tres niveles tienen `createdAt`,
así que la regla es una sola y vale para los tres.

Se eligió derivar y no un casillero por el mismo motivo que rige en el resto del
dominio: el puntaje de un pedido, el sprint de una tarea y las fechas de un
roadmap se calculan porque escribirlos a mano sale mal. Un casillero "no
planificado" tendría el problema agravado de que nadie gana nada marcándolo.

**Lo que la regla concede:** trabajo creado antes del compromiso pero que nadie
discutió figura como planificado. Es un error posible y aceptable — el momento del
compromiso es justamente cuando alguien mira la lista y dice que sí.

**Lo que la regla no puede decir:** si un roadmap nunca salió de borrador no hay
`committedAt`, y entonces **nada se marca**. Es deliberado: sin plan comprometido,
la pregunta "¿estaba planificado?" no tiene respuesta, y es mejor no afirmar nada
que afirmar que todo estaba en plan.

### El origen es el vínculo, no un adjetivo

La marca dice *que* no estaba planificado. El vínculo con el pedido o el reporte
que lo originó dice *por qué*, quién lo pidió, cuándo, y si era interno o externo.

Un booleano no explica nada; un vínculo explica todo. Y como consecuencia útil,
el trabajo no planificado **sin** vínculo es una señal por derecho propio: entró
trabajo que nadie pidió formalmente.

### El bug es una tarea, no una entidad

Un bug es trabajo: tiene responsable, estimación, estado, sprint y criterios de
aceptación. Todo eso ya existe en `Task`. Una entidad nueva sería un cuarto
universo paralelo con los mismos campos y la mitad de las funciones.

Lo que se agrega es lo que un bug tiene y una tarea no:

- **`WorkKind.BUG`.** No es una etiqueta: los factores de estimación van de 0,5 a
  1,0 según cuánto acelera el asistente, y arreglar es donde menos acelera porque
  el tiempo se va en reproducir. Le corresponde un factor propio, cerca de 1. Y es
  lo que permite medir qué fracción del período se fue en arreglar en vez de
  construir, que es el único número con el que se justifica trabajo de deuda
  técnica.
- **Severidad, como campo propio.** No se recicla la prioridad porque no son lo
  mismo: la prioridad es lo que el área decide, la severidad es lo que le pasa a
  quien lo sufre. Un defecto puede ser gravísimo para tres personas y de prioridad
  baja, y esa tensión es información — colapsarlos en un campo la borra.

La severidad sólo tiene sentido en un bug, así que se exige cuando la clase de
trabajo es `BUG` y se rechaza en el resto. Una columna que a veces significa algo
y a veces no es una columna que se llena con basura.

### Interno y externo van en la puerta, no en el trabajo

Quién reportó el defecto o hizo el pedido no cambia en qué consiste el trabajo:
cambia el reloj con el que se lo atiende y a quién hay que contarle cómo va. Eso
es información del pedido.

Va en `AdHocRequest` junto con la clase —pedido o bug— y quién pide.

### Una sola entidad de entrada, no dos

`AdHocRequest` absorbe los reportes de bug en vez de que aparezca un `BugReport`
al lado. Estructuralmente son lo mismo: alguien, de adentro o de afuera, informa
algo que no estaba en el plan, con un impacto y una urgencia.

Separarlos duplicaría la pantalla, la autorización, la conversión a trabajo y el
listado en el resumen ejecutivo, a cambio de un nombre más preciso.

### Dónde aterriza lo que se convierte

En el roadmap del período. Si hay un proyecto con el que el pedido tiene relación,
va ahí; si no la tiene, se crea un proyecto propio en vez de forzarlo dentro de
uno que no le corresponde.

No se elige por el sistema: lo elige quien convierte, que es quien sabe si hay
relación. Lo que el sistema garantiza es que en los tres niveles quede visible que
no estaba planificado, para que un proyecto nuevo a mitad de período no se
confunda con uno comprometido desde el arranque.

## Risks / Trade-offs

- **La marca se puede leer como un reproche.** Un área cuyo trabajo aparece
  marcado puede querer esconderlo —creando el trabajo antes de comprometer el
  plan, o no registrando el pedido—. Se mitiga con el encuadre: es un dato de
  planificación, y lo que habilita es discutir la reserva del período siguiente,
  no señalar a nadie. No se mitiga con la técnica.

- **`committedAt` es un momento único y no se puede corregir.** Si alguien saca un
  roadmap de borrador por error, todo lo creado después queda marcado. Se acepta:
  volver a abrirlo sería reescribir el compromiso, que es exactamente lo que la
  marca existe para impedir.

- **Los roadmaps existentes quedan sin clasificar.** No tienen momento de
  compromiso y no se les puede inventar uno. Van a mostrar todo su trabajo sin
  marca, hasta que empiece un período nuevo. Es la opción honesta.

- **Que la severidad se llene por costumbre.** Un campo obligatorio se completa
  con el primer valor de la lista. Se acota exigiéndolo sólo en bugs, y
  describiendo cada nivel por lo que le pasa a quien lo sufre y no por una escala
  abstracta.

## Migration Plan

Las columnas nuevas son todas opcionales, así que la migración no toca datos.

`Roadmap.committedAt` queda nulo en los roadmaps que ya existen, incluidos los que
están en ejecución. **No se rellena**: sin él, su trabajo no se clasifica, que es
preferible a clasificarlo mal con una fecha inventada.

Para volver atrás alcanza con quitar las columnas; nada de lo existente depende de
ellas.

## Open Questions

- **Si el trabajo no planificado debería poder incorporarse al plan.** Un pedido
  que se acuerda formalmente y se agrega al roadmap sigue apareciendo como no
  planificado, que es correcto para medir, pero puede resultar molesto para
  quienes lo acordaron. Conviene esperar a que alguien lo pida.
- **Si la wishlist debería convertir también.** El pasaje de un ítem priorizado a
  trabajo usa la misma conversión, pero el ítem priorizado **sí** estaba
  planificado si se lo convierte antes de comprometer el roadmap. La regla lo
  resuelve sola; lo que falta decidir es si conviene un camino aparte en la
  interfaz.
