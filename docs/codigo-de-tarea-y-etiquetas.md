# El código de la tarea y las etiquetas: por qué así

Dos decisiones que se toman una vez y después no se pueden cambiar sin costo: la
forma del número con el que se nombra una tarea, y el alcance del catálogo de
etiquetas. Este documento deja por qué quedaron como quedaron, con lo que se
midió antes de decidir.

## Lo que se encontró

El síntoma fue un reclamo repetido: **«sigo sin ver los números de tickets»**.

El panel de la tarea sí dibuja un número: lo agregó el commit `0aa4833`, en el
encabezado, en monoespaciada y con enlace al origen
(`src/components/tasks/task-panel.tsx`). No era la pantalla. Lo que faltaba era
el dato: la única fuente era `Task.externalId`, y esa columna sólo la escribía
el importador de Azure DevOps.

Línea de base (04/09/2026, base de desarrollo local):

| Medición | Valor |
|---|---|
| Tareas | 83 |
| Tareas con `externalId` | 67 |
| Tareas sin ningún número | **16** |
| Proyectos | 9 |

Los 16 son los creados en la aplicación o por el servidor MCP. La proporción va
a empeorar sola: cada tarea nueva nace sin número, y las 67 con número son un
stock que no crece salvo que se vuelva a importar.

La consecuencia se veía en el campo. La descripción de una tarea creada por el
asistente arrancaba con el renglón `ADO: AB#16022`, tipeado dentro del texto
porque no había dónde ponerlo. **Un dato que se copia en la descripción es un
dato que el sistema no tiene**: no se puede buscar por él, no se puede filtrar y
no aparece en una exportación.

Y no se podía arreglar escribiendo en `externalId`. Esa columna es la mitad de
`@@unique([externalSource, externalId])`, que es la **clave de reconciliación**
con la que el importador encuentra lo que ya cargó. Meterle una serie propia
rompe el re-import, que es re-ejecutable por diseño.

## Por qué el código se congela

`Task.code` guarda la cadena completa —`PLAT-12`—, no el par clave-más-número
para componer al leer.

La alternativa era derivar `${project.key}-${task.number}` en cada lectura. Es
una columna menos y evita el contador. Se descartó por lo único que un número
promete: **que se pueda copiar**. Con el código derivado, dos cosas normales le
cambian el nombre a una tarea ya citada en un chat, un commit o un acta:

- **renombrar la clave del proyecto**, que el formulario permite;
- **mover la tarea de proyecto**, que ya pasa cuando se traslada una fase entre
  proyectos.

Un identificador que se reescribe solo no es un identificador. El precio de
congelarlo es visible y se aceptó: un proyecto que cambia de clave queda con
tareas viejas con el prefijo anterior. Es lo mismo que hace cualquier
herramienta que renombra proyectos, y es preferible a mentirle a quien copió.

## Por qué el contador vive en el proyecto

`Project.taskSeq` se incrementa con `increment: 1` dentro de la transacción del
alta. La alternativa —`max(number) + 1` sobre las tareas del proyecto— le da el
mismo número a dos altas simultáneas, y crear varias tareas de una pasada es
justo lo que hace el asistente por el servidor MCP.

`Task.code` es único además del contador. No es redundante: si una clave queda
libre al renombrar un proyecto y otro proyecto la toma después, su serie puede
pisar códigos existentes. `allocateTaskCode` avanza el contador hasta encontrar
libre en vez de fallar.

## Por qué la asignación no vive en el servicio

`allocateTaskCode` está en `src/lib/task-code.ts` y recibe el cliente de Prisma
que le pasen, en vez de estar dentro de `createTask`.

El motivo es que **el importador escribe con Prisma directo a propósito** —lo
explica su propio encabezado: `createTask` dispara notificaciones y manda
correos, y valida reglas pensadas para el formulario—. De las 83 tareas de la
base, 67 entraron por ahí. Si la asignación viviera en el servicio, cuatro de
cada cinco tareas del sistema seguirían naciendo sin número, que es exactamente
el problema que este cambio cierra.

Por la misma razón la clave del proyecto se **asegura cuando se la necesita**
(`ensureProjectKey`) en vez de exigirse al crear el proyecto: un camino de alta
que no pasa por el formulario —un script, una fixture— dejaría el proyecto sin
clave y la tarea sin número.

## Por qué el catálogo de etiquetas es por squad

Las etiquetas son de alta por tipeo, como en Azure DevOps: quien tiene permiso
de escritura crea una escribiéndola. Lo que se decidió fue el **alcance del
vocabulario**, y quedó por squad —`Tag.squadId`, único `(squadId, slug)`—.

Tres opciones estaban sobre la mesa:

| Opción | Qué se gana | Qué se pierde |
|---|---|---|
| Por squad | El recorte que ya rige para todo lo que se lee | Comparar entre squads |
| Global libre | Un vocabulario para toda el área | Cada squad ensucia el de los otros |
| Global curado | Vocabulario limpio y comparable | No se puede etiquetar sin pasar por admin |

Se eligió por squad por consistencia: el alcance de lectura de la aplicación ya
es ese —`taskScope` y `projectScope` en `src/lib/squad-filter.ts`—, y un catálogo
con otro alcance obligaría a explicar dos reglas distintas de visibilidad en la
misma pantalla. La curaduría se descartó porque frena el uso: si la etiqueta no
existe hay que pedirla, y una etiqueta que hay que pedir no se pone.

Lo que evita el desorden no es la administración previa sino el `slug`
—minúsculas, sin acentos, espacios colapsados—: `Deuda Técnica` y
`deuda tecnica` caen en la misma fila. Es el problema que ADO tiene con sus
etiquetas libres y que no valía la pena copiar.

Dos consecuencias asumidas:

- **La misma palabra en dos squads son dos filas.** Es el costo de elegir
  alcance por squad. `listTagCatalog` las colapsa por `slug` al mostrar, así que
  quien mira dos squads ve una entrada por palabra.
- **El catálogo se ensucia con etiquetas de un solo uso.** El orden por cantidad
  de tareas manda esa basura al fondo sin necesidad de limpiarla. No se agregó
  pantalla de administración: si aparece la necesidad, es otro cambio.

## Por qué las etiquetas no tienen color

El color ya significa algo en este producto: en el tablero, el fondo rojo es
bloqueada y el ámbar es atrasada, y hay un glosario en la propia pantalla que lo
explica. Una etiqueta con color propio se leería como un estado. Los chips van
neutros.

## Por qué la subtarea se crea en línea y no en un formulario

El alta desde la solapa de relaciones es un campo de título y un botón, no el
`TaskFormDialog` que usa el árbol del proyecto.

Dos razones. La primera es técnica: **el panel ya es un modal**, y un diálogo
sobre otro pelea el foco, vuelve ambigua la tecla Escape y tapa justamente la
lista a la que se está agregando. La segunda es del momento: la subtarea se le
ocurre a alguien mirando la tarea, y pedirle los doce campos del formulario en
ese instante es lo que hacía que no la creara —el único camino era cerrar el
panel, ir a la pantalla del proyecto y buscar la fila en el árbol—.

Las reglas del árbol no cambiaron: un solo nivel y ocho hermanas como máximo, y
la interfaz no ofrece el alta cuando la regla la va a rechazar.
