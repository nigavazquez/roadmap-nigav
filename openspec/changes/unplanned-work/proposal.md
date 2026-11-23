## Why

Hay tres puertas por las que entra trabajo al área y **ninguna produce trabajo**.

La wishlist llega hasta "priorizado" y su propia especificación aclara que
*priorizar no es planificar*: el pasaje a trabajo quedó explícitamente para una
fase posterior. Los pedidos urgentes se registran para *"dejar constancia y
justificar desvíos"*, pero un pedido no tiene sprint, ni subtareas, ni criterios
de aceptación, ni entra al tablero: si resulta que son tres días de trabajo, hay
que copiarlo a mano como tarea y se pierde de dónde salió. Y los bugs no existen:
no hay un solo lugar en el modelo, en los catálogos ni en las especificaciones
donde se los nombre.

Es la misma pieza faltante tres veces.

La consecuencia práctica aparece al cerrar un quarter. La pregunta *"¿por qué no
llegamos a lo que nos comprometimos?"* hoy se contesta con una lista de pedidos
urgentes sin horas —el resumen ejecutivo ni siquiera lleva el campo—, en vez de
con la proporción del período que se fue en trabajo que nadie había planificado.

Y la línea base no ayuda, aunque suene a que debería: se congela *"cuando una
tarea recibe fecha fin por primera vez"*, o sea por tarea y no por plan. Una tarea
creada a mitad del quarter recibe su propia línea base y figura perfectamente en
plan. **Un quarter que duplicó su alcance se ve cien por ciento sobre la línea
base.**

## What Changes

- **Un pedido, un bug o un ítem de wishlist se convierten en trabajo**, en vez de
  quedar en un registro paralelo. La conversión se construye una sola vez y las
  tres puertas la usan.
- **El trabajo que no estaba planificado queda marcado como tal**, en el proyecto,
  en la fase y en la tarea. La marca se **deriva** de cuándo se comprometió el
  roadmap: no se tipea, porque un casillero que alguien tiene que acordarse de
  marcar va a estar mal la mitad de las veces —el mismo criterio que ya rige para
  el puntaje de un pedido, el sprint de una tarea y las fechas de un roadmap—.
- **El roadmap gana el momento en que su plan deja de ser un borrador.** Es lo que
  permite responder qué estaba comprometido y qué llegó después. Hoy el estado
  distingue borrador de planificado, pero no queda registrado cuándo pasó.
- **Aparece el bug como clase de trabajo, no como entidad nueva.** Un bug es una
  tarea con otro origen. Lo que se agrega es el tipo de trabajo `BUG` —que además
  le da su propio factor de estimación— y la **severidad**, que es un campo
  propio y no la prioridad reciclada.
- **El origen se registra: interno o externo.** Quién sufre el defecto o quién
  hace el pedido cambia el reloj con el que se lo atiende, y es información de la
  puerta de entrada, no del trabajo.
- **Quien pide deja de ser texto libre.** Es la misma corrección que la wishlist
  ya aplicó a su solicitante, por el mismo motivo: hoy la misma persona figura
  con dos grafías distintas.

## Capabilities

### Modified Capabilities

- `demand-intake`: hoy describe cómo entra la demanda **antes** de planificar un
  quarter. Se amplía a toda la demanda, incluida la que llega con el quarter en
  marcha, y se le agrega lo que faltaba en las tres puertas: la conversión a
  trabajo.
- `task-management`: el trabajo gana la marca de no planificado, la clase `BUG` y
  la severidad.

## Impact

- **Base de datos:** `Roadmap` gana el momento del compromiso. `Task` gana
  severidad y el vínculo con lo que la originó. `AdHocRequest` gana clase
  —pedido o bug—, origen interno o externo, severidad, quien pide como persona
  del sistema, y el vínculo con el trabajo que produjo. Dos enumeraciones nuevas
  y un valor nuevo en `WorkKind`.
- **Código:** un servicio de conversión compartido, la derivación de la marca en
  `src/lib/business.ts`, y la marca visible en tablero, línea de tiempo y
  listados.
- **Datos existentes:** los roadmaps que ya están en ejecución no tienen momento
  de compromiso. Sin él, **nada se marca como no planificado**, que es lo correcto:
  es preferible no afirmar nada a inventar una fecha y clasificar mal el trabajo
  que ya existe.
- **Riesgo:** que la marca se lea como un reproche. Es un dato de planificación,
  no una falta: la reacción esperada de un área cuyo trabajo aparece marcado no
  es esconderlo sino discutir la reserva del período siguiente.

## Out of Scope

- **La capacidad no cambia.** Que el trabajo no planificado consuma horas
  declaradas, y que el período se planifique con una reserva, queda para más
  adelante. Es la consecuencia natural de este cambio, pero no su condición:
  primero hay que poder medir cuánto es.
- Acuerdos de nivel de servicio por severidad o por origen.
- La restauración de lo eliminado y la papelera, que son de otro trabajo.
