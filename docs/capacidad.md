# Capacidad del equipo y estimación asistida

Es lo que roadmap-it hace y Azure DevOps no: **sumar las horas de las tareas
hijas y mostrarlas agregadas en la fase**, y comparar ese total contra la
capacidad real de cada persona.

## Cómo se suman las horas

La regla vive en `sumSubtree` / `sumRoots` (`src/lib/business.ts`) y es:

```
horas(tarea) = max(horas propias, Σ horas de las hijas)
horas(fase)  = Σ horas(t) para las tareas de la fase con parentId = null
```

Los dos detalles importan:

- **`max` y no la suma.** Hay tareas padre que traen estimación propia *y*
  además hijas estimadas. Quedarse sólo con las hijas descartaría el trabajo
  del padre que todavía no está desglosado; sumar ambos sería contar dos veces.
- **Sólo tareas raíz por fase.** Al importar, una subtarea hereda el `phaseId`
  de su Feature ancestro, así que sumar todas las tareas con ese `phaseId`
  contaría padres e hijas. Filtrar por `parentId = null` es además exactamente
  lo que agrupa la pantalla de detalle de proyecto.

Sobre el tablero de Platform la diferencia es visible: la fase **NetSuite** da
**328 h** con la regla correcta y 343 h con la suma ingenua.

Los totales viven en columnas `derived*` (`Phase.derivedEstimatedHours`,
`Project.derivedEstimatedHours`, `Task.derivedEstimatedHours`) y los mantiene
`recomputeHours` en `src/modules/tasks/service.ts` en cada escritura de tarea.
El importador usa **las mismas funciones**, para que el número del import y el
de editar en la app no puedan divergir.

## Cobertura: el número que evita mentir

El 39 % de las tareas importadas no tiene horas cargadas. Un total sin contexto
se lee como si estuviera completo, así que en todos lados se muestra **cuántas
de las tareas están estimadas**: `3/18 estimadas` en la fase, y un aviso
explícito en la vista de capacidad.

Por decisión, a una tarea sin estimación **no se le inventa un número**: una
capacidad calculada sobre datos inventados es peor que una incompleta y
declarada como tal.

## Numeración de los sprints

Azure DevOps numera de corrido desde que arrancó el proyecto —el "Sprint 43" es
el 43° de la historia—, lo que no ubica a nadie. roadmap-it renumera **por
año**: `Sprint 17 · 2026`.

El número sale de la cadencia quincenal del equipo (14 días exactos, siempre
lunes): es la cantidad de períodos de 14 días desde el primer sprint que arrancó
ese año. Se calcula retrocediendo desde la fecha de inicio hasta salir del año
(`sprintNumberInYear` en `src/lib/business.ts`), en vez de hardcodear un
offset, así que sigue funcionando al cambiar de año sin tocar código.

| Azure DevOps | roadmap-it | Inicio |
|---|---|---|
| Sprint 37 | Sprint 11 · 2026 | 25/05/2026 |
| Sprint 42 | Sprint 16 · 2026 | 03/08/2026 |
| Sprint 43 | Sprint 17 · 2026 | 17/08/2026 |
| Sprint 45 | Sprint 19 · 2026 | 14/09/2026 |

`year` y `number` son columnas, no se parsean del nombre, y la unicidad es
`(año, número)`: desde `dc17168` (24/08/2026) el calendario es uno solo para toda
el área y se genera por año en **Settings**, en vez de un juego de sprints por
squad importado de ADO. El número original de ADO no se guarda: el vínculo con
el work item queda en `externalId`.

## Capacidad

`/capacity` compara, sprint por sprint, lo asignado a cada persona contra las
horas que declaró disponibles (`SprintCapacity`). El semáforo sale de
`capacityStatus` (`src/lib/business.ts`):

| Carga | Estado |
|---|---|
| ≤ 85 % | Verde |
| 85–100 % | Amarillo |
| > 100 % | Rojo |

Sin capacidad cargada **no hay semáforo**: pintar verde por defecto sería
afirmar que el trabajo entra sin saberlo.

### La demanda del sprint sigue la regla del árbol

Hasta el 01/10/2026 la demanda de un sprint sumaba las horas **propias** de cada
tarea abierta, padres y subtareas por igual. Con eso se quería imputar cada hora a
quien la hace, porque una subtarea puede tener otro responsable que su padre, pero
se contaba dos veces todo árbol que estuviera entero en el sprint: el padre de 92 h
con 25 h de hijas figuraba como **117 h**.

Ahora cada tarea aporta su **parte propia** (`ownShare` en `src/lib/business.ts`):

```
propia(t) = max(0, horas propias(t) − Σ derivadas(hijas))
```

Como `derivadas(t) = propia(t) + Σ derivadas(hijas)`, sumar las partes propias de
un árbol entero da exactamente lo mismo que la fase. Y cada hora sigue en manos de
su responsable. En el ejemplo, el responsable del padre recibe 67 h, el de las
hijas 25 h, y el sprint suma 92 h. Si el desglose supera al padre, el padre no
aporta nada y mandan las hijas. Las hijas se descuentan aunque estén en otro sprint
o cerradas, porque lo que importa es cuánto del padre ya se desglosó. El backlog
usa la misma cuenta.

La cobertura (`14/19 estimated`) no cambió: sigue contando las tareas con horas
propias, el mismo criterio que la cabecera de fase.

### La disponibilidad es la del squad

Con el calendario compartido, un sprint trae la capacidad que cargó **cualquier**
squad, y hasta el 01/10/2026 la vista de un squad la sumaba entera. Ahora sólo
cuenta la de las personas del squad activo. Un responsable de otro squad que tenga
tareas del squad aparece con su demanda pero sin disponibilidad ni semáforo,
porque sus horas declaradas son de otro squad. El servidor tampoco acepta capacidad
para alguien de afuera (`setCapacity`), aunque el formulario no lo ofrezca.

El **backlog** (tareas abiertas sin sprint) queda fuera del cálculo —no está
comprometido a ningún período— pero se muestra con su total para que se vea
cuánto trabajo hay esperando.

Quién puede cargar capacidad: los roles globales Administrador y Technical Lead
(`capacity:manage`).

## Capacidad por atención humana

Desde el 01/10/2026 cada squad elige cómo mide su capacidad
(`Squad.capacityModel`). Todos arrancan en **horas**, que es lo de arriba y se ve
igual que antes. El modo **por atención** es para quien trabaja con agentes de IA
en paralelo, como Platform.

**Por qué.** Cuando una persona lleva varios frentes a la vez y los ejecuta un
agente, las horas estimadas dejan de medir lo que se agota. El squad se queda sin
**atención**: decidir, revisar lo que produjo el agente, probar y coordinar. En
horas, Platform daba sobrecarga cuando había lugar, y no mostraba ni el exceso de
frentes abiertos ni el soporte que se come el foco.

| Métrica | Cómo se calcula | Dónde vive |
|---|---|---|
| **WIP** | Tareas en curso o en revisión de la persona, del squad, que no son KTLO. Una subtarea dentro de un padre también en curso de la misma persona cuenta como el mismo frente, y lo bloqueado no cuenta. Es el estado de ahora: sólo aparece en el sprint en curso. | `isFront`, `wipSemaphore` |
| **Semáforo de WIP** | Por debajo del tope verde, en el tope ámbar, por encima rojo. El tope es `Squad.wipLimit`, 3 por defecto: hasta 2 verde, 3 ámbar, 4 rojo. | `wipSemaphore` |
| **Tamaño S/M/L** | `Task.size`, en atención humana: S menos de un día de foco, M de uno a tres, L más de tres. Una L sin subtareas es la señal de que hay que dividirla. | `AttentionSize` |
| **KTLO** | Horas declaradas por persona y sprint (`ktloPlannedHours`, `ktloActualHours`), en el mismo formulario que el foco. Se usa la real si se cargó; si no, la planificada, y se dice cuál. El porcentaje es contra el foco, y sin foco no se calcula. | `ktloHours`, `ktloShare` |
| **Estado** | Manda el WIP. Un KTLO por encima del 40 % del foco (`KTLO_REFERENCE`) lo sube a ámbar. | `attentionStatus` |
| **Cerradas** | Tareas completadas con `actualEnd` dentro del sprint, más la mediana de días hábiles de "en curso" a "terminada" por tamaño. Las que no tienen arranque real cuentan como cerradas, pero no entran a la mediana. | `listSprintAttention` |

Tres decisiones con su razón:

- **El KTLO se declara, no se deduce.** `spentHours` sale de las fechas reales, y
  con agentes eso es justo lo que no mide la atención. Un registro de horas por
  tarea nadie lo iba a cargar. Las tareas de tipo `KTLO` (`WorkKind`) existen para
  que el soporte no cuente como frente ni en la composición por tamaño.
- **El modo es del squad, no de la tribu.** Con una tribu o con "todos" a la
  vista rige el modo por horas, aunque algún squad haya elegido atención: mezclar
  modos en una misma tarjeta no dice nada.
- **Editar no borra lo que no se tocó.** `size` y `workKind` tienen tres estados
  en el formulario y en el MCP: ausente no se toca, vacío o `null` borra, y un
  valor se escribe. Si no, el alta rápida y los llamadores viejos borraban el
  `workKind` que había cargado el import de ADO. El formulario de capacidad no
  manda un KTLO vacío, por la misma razón.

**Las personas dadas de baja no aparecen** en ninguno de los dos modos, y la
disponibilidad que tuvieran cargada no suma. Su trabajo no desaparece. En horas
cuenta como trabajo sin responsable activo; en atención, sus frentes en curso no
son WIP de nadie y se avisan aparte para que alguien los reasigne. Es el trabajo
huérfano de las bajas anteriores (ver `docs/trabajo-huerfano.md`): apareció el
01/10/2026, cuando una persona dada de baja figuraba en la tabla de Platform con
dos frentes y estado verde.

El modo se cambia en **Administration › Squads**, editando el squad. La
herramienta MCP `capacity` informa `capacityModel` y `wipLimit`, y en modo por
atención agrega `attention` a cada sprint.

## Estimación asistida

El equipo desarrolla con Claude Max, así que las estimaciones cargadas en ADO
sobreestiman. `EstimationFactor` guarda un coeficiente por tipo de trabajo:

```
sugerido = estimado × factor
```

Los valores iniciales (editables en **Ajustes**, permiso `settings:manage`):

| Tipo de trabajo | Factor | Criterio |
|---|---:|---|
| Construcción | 0,50 | Código nuevo: donde más rinde el asistente |
| Integración | 0,65 | El patrón se repite, pero hay que validar contra el sistema externo |
| Deuda técnica | 0,70 | Leer y entender lo existente se acelera bastante |
| Infraestructura | 0,75 | El cuello de botella son los tiempos de aplicar y verificar |
| Gobernanza | 0,90 | Acordar con personas no se acelera |
| Análisis | 0,90 | El límite es la disponibilidad de quien tiene el contexto |
| Sin clasificar | 1,00 | No se ajusta lo que no se sabe clasificar |

El tipo de trabajo se infiere de los tags `type:*` de ADO durante el import
(`type:build` → Construcción, etc.). Las tareas sin tag reconocido quedan en
"Sin clasificar", con factor 1,00.

Cada cambio de factor se audita en `ActivityLog`: mover un factor mueve todas
las estimaciones sugeridas del tablero.

## Lo que esto todavía no responde

- **Velocity y utilización reales.** No existe `TimeEntry`: `spentHours` es un
  escalar que alguien sobrescribe, sin historia de quién imputó qué y cuándo.
- **Proyección del backlog** sobre sprints futuros ("¿cuándo entra esto?").

---

# Marca

El producto se llama **Roadmap IT**. El nombre vive en `src/config/brand.ts` y
de ahí lo toman el sidebar, el login, el `<title>`, los mails, el Excel, el PDF
ejecutivo y el .ics — un solo lugar, para que el próximo cambio no sea una
cacería de literales. El test del mailer también compara contra la constante y
no contra el texto.

## El logo es una máscara, no una imagen

Los SVG de marca son blancos sobre transparente y se usan como **canal alfa**:
en vez de mantener dos variantes (una clara y una oscura, que además se
desincronizan), se pintan con `mask-image` + `bg-current`: el mismo
archivo toma el color del contexto y funciona en claro, en oscuro y sobre el
azul del item seleccionado.

Hay dos piezas:

| Asset | Dónde | Por qué |
|---|---|---|
| `mark.svg` (248×177) | sidebar | a 28 px la palabra no se leería |
| `lockup.svg` (388×237) | login | hay lugar para el logo completo |

En el login el logo **es** el título: el nombre ya está dibujado en la marca, y
repetirlo en un `<h1>` al lado sería decirlo dos veces. El texto accesible viaja
en el `aria-label` y en un `sr-only`.

## Favicon

`src/app/icon.svg` con el monograma, y se borró el `favicon.ico` que venía del
scaffold de create-next-app — era el logo de Next y, al declararse primero en el
HTML, era el que se veía en la pestaña.

Ese sí va **blanco sobre plancha azul**: un favicon monocromo transparente desaparece en la mitad de los temas de navegador.

---

# Tablero Kanban

## Colores de las tarjetas

La tarjeta entera se tiñe según su situación, con los tokens `--tone-*-bg` que
ya están definidos para claro y oscuro (tintes suaves, no colores plenos):

| Color | Significado |
|---|---|
| Rojo suave | Bloqueada: tiene un bloqueo abierto |
| Ámbar suave | Atrasada: pasó su fecha de vencimiento |

El rojo va al bloqueo porque es lo más grave: una tarea atrasada al menos avanza,
una bloqueada no.

**Bloqueada gana sobre atrasada** cuando se dan las dos: si algo está trabado,
eso explica el atraso y es la acción que hay que tomar. El badge de días de
atraso se sigue mostrando.

Todo lo asociado al atraso usa el ámbar —el badge `+33 d`, el contador por
columna y la fecha vencida— para que el rojo signifique una sola cosa.

Arriba del tablero hay un glosario con esos dos colores, porque un tinte sin
leyenda hay que adivinarlo.

## Atraso a la vista

Cada tarjeta vencida lleva un badge rojo con los días de atraso (`+33 d`), y el
encabezado de cada columna muestra cuántas de sus tarjetas están vencidas. El
cálculo usa `daysUntil` (`src/lib/dates.ts`), en días de calendario y zona
argentina; las tareas completadas o canceladas no cuentan como vencidas.

## Click y arrastre

Antes toda la tarjeta era el asidero de arrastre, así que no se podía clickear.
Ahora:

- **Los 6 puntitos arrastran** (`setActivatorNodeRef` de dnd-kit); el resto de
  la tarjeta queda libre.
- **Click en el título abre la tarea en modo lectura**
  (`TaskDetailDialog`): estado, prioridad, avance, descripción, criterios de
  aceptación, fechas, horas, responsable, colaboradores, bloqueo vigente y link
  al work item de origen. Desde ahí, el botón **Editar** abre el formulario, y
  sólo aparece para quien puede modificar la tarea.

  Ver y editar son cosas distintas: abrir el formulario de entrada de una
  invita a modificar algo sin querer cuando lo único que se buscaba era mirar.

  Las descripciones que llegan de Azure DevOps están escritas en **Markdown**,
  así que se renderizan (`src/lib/markdown.ts` + `src/components/shared/markdown.tsx`).
  En texto plano se leían los `##`, los `*` y los backticks crudos. El parser
  cubre el subconjunto que realmente aparece —negrita, viñetas, código inline,
  listas numeradas, encabezados y bloques de código—, medido sobre los 586
  textos del tablero. No genera HTML ni usa `dangerouslySetInnerHTML`: devuelve
  datos y React escapa el texto; los links sólo se activan para `http(s)`.

## Un id fijo para el drag & drop

dnd-kit numera el `aria-describedby` de cada tarjeta con un **contador de
módulo**. En el servidor ese contador sobrevive entre requests —el segundo
render de `/kanban` emite `DndDescribedBy-0`, el tercero `-1`, y así— mientras
el browser arranca siempre en 0. Resultado: el HTML servido y el hidratado no
coinciden y React tira un error de hidratación en la consola.

Se arregla pasándole un `id` fijo al `DndContext`: la librería usa ese valor tal
cual en vez de pedirle uno al contador. El atributo queda igual en los dos
lados, comprobado pidiendo la página tres veces seguidas.

El resto de los ids que genera dnd-kit no llega al HTML servido: la región de
anuncios para lectores de pantalla va por un portal a `body` —que no se
renderiza en el servidor— y las claves internas de `useDraggable` /
`useDroppable` no son atributos del DOM.

## Criterios de aceptación con casillas

Los criterios se muestran como una checklist tildable, con una barra de avance
y el contador `3/8 cumplidos`.

El estado se guarda **dentro del mismo campo de texto**, con la sintaxis
estándar de Markdown (`- [x] criterio`). No hace falta una tabla aparte, el
texto se sigue editando a mano desde el formulario de la tarea, y el dato
sobrevive a una exportación.

De los 167 criterios cargados en el tablero, 153 están escritos como viñetas
comunes y sólo 3 usan casillas. Por eso **una viñeta común cuenta como criterio
sin cumplir**: esperar a que alguien reescriba todo con `- [ ]` sería no mostrar
nada. Al tildarla, la línea se convierte a casilla conservando su sangría y su
marcador (`-`, `*` o `1.`).

Cada cambio queda en el historial con el criterio afectado, no con el texto
completo, que sería ilegible.

Requiere permiso de edición sobre la tarea (`task:update`); quien sólo puede ver
las ve tildadas pero deshabilitadas.

## Bloqueos con motivo

Soltar una tarjeta en **Bloqueado** abre un diálogo que pide qué la bloquea
(obligatorio), quién la destraba y para cuándo. Si se cancela, la tarjeta vuelve
a su columna: **no se puede bloquear una tarea sin explicar por qué**, porque un
bloqueo sin motivo no le sirve a nadie y el dato que no se pide en el momento no
se carga nunca.

El motivo se guarda en la entidad `Blocker` que ya existía, colgada de la tarea
y de su proyecto, así que el mismo bloqueo aparece en `/blockers` y en el
resumen ejecutivo sin cargarlo dos veces. La tarjeta lo muestra con un candado.

Dos comportamientos que conviene saber:

- **Re-bloquear actualiza el motivo** en vez de acumular bloqueos: interesa el
  motivo vigente, no el historial de reintentos.
- **Sacar la tarea de Bloqueado resuelve sus bloqueos abiertos**
  (`resolveTaskBlockers`), para que no queden bloqueos vivos sobre tareas que ya
  avanzan ensuciando los informes.

## Selector de sprint

El tablero arranca en el **sprint en curso**. Si hoy no cae dentro de ninguno
—entre dos sprints, o antes de importar— muestra todo, en vez de un tablero
vacío. El desplegable lista los sprints del squad más "Backlog sin sprint" y
"Todos los sprints", y el filtro viaja en la URL, así que un tablero filtrado se
comparte por link.

## De dónde sale el sprint de una tarea

El filtro por sprint funcionaba desde el principio; lo que no existía era una
forma de **asignar** sprint. `Task.sprintId` lo escribía únicamente el import de
ADO: ni el formulario, ni el schema, ni el service lo tocaban. Toda tarea creada
en la app nacía en el backlog para siempre.

La solución es **un solo campo con una marca de intención**, no un par
manual/derivado:

| Campo | Qué significa |
|---|---|
| `sprintId` | El sprint. Lo leen capacidad, backlog y tablero sin cambios. |
| `sprintPinned` | Alguien lo eligió a mano; las fechas dejan de moverlo. |

Cuando no está pineado, el sprint sale de la **fecha fin**: el sprint cuyo rango
la contiene. La fecha fin y no la de inicio porque el sprint es dónde la tarea
se compromete a aterrizar.

**Por qué la regla es ésta y no otra:** de las 107 tareas que traían iteración
de ADO, **101 caen exactamente en el sprint que implica su fecha fin**. La regla
reproduce la decisión humana en el 94% de los casos. Las 6 que discrepan quedan
pineadas por la migración, porque una discrepancia declarada vale más que un
número "corregido" en silencio. Probamos también usar `startDate` como respaldo
cuando no hay fecha fin: sumaba **cero** tareas, así que no está.

El par derivado/manual del resto del sistema (`progress` / `derivedProgress`)
acá no aplica: existe donde los dos valores se muestran juntos. Un segundo campo
de sprint sólo agregaría una fuente de verdad capaz de discrepar, y obligaría a
tocar cada consulta de capacidad y de backlog.

### El scope por squad no es opcional

Los sprints pertenecen a un squad. Sin filtrar por squad, una tarea de
Infraestructura IT caería en un sprint de Platform sólo porque las fechas se
solapan — y eso es exactamente lo que pasa con estos datos: de las 81 tareas sin
sprint, **46 son de Infraestructura IT**, que no tiene sprints cargados, y las
34 de Platform **no tienen fecha fin**. Por eso el backfill sólo alcanzó a 1
tarea. El valor de derivar no está en el backfill sino de acá en adelante.

Elegir a mano un sprint de otro squad se rechaza con un error de validación, no
se ignora en silencio.

### En el formulario

Un selector "Sprint" que arranca en **Automático (por fecha fin)** y avisa a
dónde cayó: *"Automático por fecha fin: Sprint 17 · 2026"*. Si la tarea está
pineada, el select muestra el sprint elegido y el cartel dice *"Fijado a mano:
las fechas ya no lo mueven"*. Volver a "Automático" devuelve el control a las
fechas.

El campo vacío significa **"que lo decidan las fechas"**, no "sin sprint": es la
razón por la que una tarea derivada muestra el select en automático y el sprint
vigente al lado, en vez de preseleccionarlo. Preseleccionarlo lo fijaría a mano
en el primer guardado, sin que nadie lo haya decidido.

El sprint no entra en la auditoría: registrar cambios de `sprintId` guardaría
pares de cuids ilegibles en el historial.

## Filtro por responsable

Junto al de sprint, con **"Sin responsable"** como opción de primera clase: son
**93 de las 188 tareas**, casi la mitad del tablero. Sin poder aislarlas no hay
forma de repartir ese trabajo. Como los demás, viaja en la URL.

---

# Árbol de tareas

## Niveles

```
Proyecto → Fase → Tarea → Subtarea (hoja)
                    0         1
```

La **subtarea es el último nivel**: no admite subtareas propias. Un árbol más
profundo vuelve ilegible el avance —que sale de las subtareas cerradas— y
convierte el listado del proyecto en una maraña de sangrías.

Los límites viven en `src/config/tasks.ts` porque los necesitan las dos puntas
—el dominio para validar y la UI para no ofrecer una acción que va a fallar— y
ese archivo es edge-safe.

| Límite | Valor |
|---|---|
| Profundidad máxima | 1 nivel de subtareas |
| Subtareas por tarea | 8 |

El tope de 8 existe porque el avance sale de las subtareas cerradas: cada una
vale 1/N, y con N grande los números dejan de moverse.

Al mover una tarea de padre, **arrastra su subárbol**: colgar una tarea que
tiene subtareas de otra tarea dejaría a esas subtareas en el nivel 2, así que se
rechaza. La validación se escribió en función de `MAX_TASK_DEPTH`, así que si el
límite cambia no hay que reescribirla.

En el menú, **"Agregar subtarea" no aparece en las subtareas** —son el último
nivel— ni en una tarea que ya tiene 8, en vez de dejar que la acción falle.

# Fases

## Toda tarea vive en una fase

Crear o editar una tarea de primer nivel **exige elegir fase**. Si el proyecto
no tiene ninguna, el formulario lo dice y deshabilita el selector: primero se
crea la fase.

Las **subtareas no la eligen**: heredan la de su tarea padre, y el dominio la
sobrescribe incluso si el formulario manda otra. Pedirla dos veces abriría la
puerta a que padre e hija terminen en fases distintas.

## Abrir una tarea desde el listado

En el árbol de tareas del detalle de proyecto, **el título abre el detalle** de
la tarea; expandir y colapsar queda en el chevrón. Es el mismo diálogo que se
abre desde el Kanban, con el botón **Editar** detrás.

El contexto que necesita el detalle —fase, sprint, colaboradores y bloqueo
vigente— viene resuelto en la misma consulta del árbol
(`listProjectTaskTree`), así que abrir una tarea no dispara una consulta por
fila.

### Cómo está armado el modal

Las descripciones de este tablero son largas (una sola columna las volvía un
muro de texto que empujaba estado, fechas, horas y criterios fuera de la
pantalla). El layout separa lo que se **lee** de lo que se **consulta**:

- **Cabecera fija**, fuera del área que scrollea: título, proyecto · fase ·
  sprint, estado, prioridad, avance y el bloqueo vigente. Es lo primero que se
  busca al abrir una tarea, así que no puede quedar debajo del fold.
- **Columna ancha**: descripción y criterios de aceptación.
- **Ficha al costado** (240 px, sticky): responsable, colaboradores, fechas y
  horas. Los campos sin valor **no se muestran**, para no llenarla de guiones.

Los tres bloques usan el mismo recuadro con encabezado
(`src/components/shared/section-card.tsx`): descripción, criterios y ficha. Con
bloques de texto sueltos separados por líneas el modal se leía como una lista de
párrafos; con el marco compartido se lee como una ficha. El contador
`3/8 cumplidos` va en el encabezado de su recuadro, igual que el título.

El diálogo pasó de `max-w-2xl` a `max-w-4xl`: el Markdown con código inline y
listas necesita ancho para no cortarse cada tres palabras.

## La deuda queda a la vista, no se reorganiza sola

Las 62 tareas creadas antes de esta regla **no se movieron**. El detalle de
proyecto avisa cuántas quedaron sin fase y el divisor "Sin fase" lleva un
contador de cuántas hay para reubicar. Inventar una fase "General" y mover todo
ahí habría reorganizado seis tableros sin que nadie lo revisara.

Por eso la columna sigue admitiendo nulo en base: la regla se aplica en el
límite del formulario (`taskFormSchema`), no como constraint.

## Por qué no copiamos el modelo de OpenProject

OpenProject tiene dos cosas distintas que llama fase:

1. **Tipo de work package `Phase`** — la fase es un work package más y contiene
   al trabajo por jerarquía.
2. **Project life cycle** (16.1) — fases definidas **a nivel sistema** (default
   PM²: Initiating, Planning, Executing, Closing), que cada proyecto activa pero
   no puede inventar. Tienen fechas, son secuenciales sin huecos, y entre ellas
   hay **phase gates**: puntos de decisión go/no-go. El work package las
   referencia con un atributo `projectPhase`, **opcional**.

Es opcional a propósito: para ellos la fase es una **capa de gobierno** —en qué
etapa del ciclo de vida está el proyecto— y no una estructura de contención.

Nuestras fases son **libres por proyecto** ("ERP", "CI"), así que
funcionan como agrupador de trabajo. Con ese diseño, exigirla es coherente;
forzar todo dentro de Initiating/Planning/Executing/Closing no organizaría nada.

**Lo que sí conviene tomar de ellos y todavía falta:** nuestras fases **no
tienen fechas**, sólo un `order`. Sin fechas una fase no puede ser una barra
propia en el Gantt ni se puede detectar una tarea que vence fuera de su fase.

---

# Descripciones largas

Las descripciones que llegan de Azure DevOps son de varios párrafos y están
escritas en Markdown. En el detalle de proyecto se mostraban **crudas** —con los
`**` y los backticks a la vista— y **completas**, así que al abrir un proyecto se
leía prosa y las tareas y el resumen quedaban fuera de la pantalla.

Ahora la descripción del proyecto y la de cada fase usan
`CollapsibleMarkdown` (`src/components/shared/collapsible-markdown.tsx`):

- Se renderiza el Markdown, con el mismo parser que el detalle de tarea.
- Se recorta a unas líneas, con difuminado en el corte y un botón **Ver más**.
  Por debajo de cierto largo no se recorta: un botón sobre dos líneas de texto
  molesta más de lo que ayuda.

El recorte usa `maxHeight` y no `line-clamp` porque el contenido tiene bloques
—párrafos y listas— y `line-clamp` sólo se porta bien con texto corrido.

---

# Detalle de proyecto · disposición

Cuatro ajustes que buscan que al abrir un proyecto se vea **estado** y no prosa:

**El Resumen a la altura del título.** La descripción bajó del encabezado a la
columna izquierda de la grilla. Desplegada empujaba el Resumen media pantalla
para abajo, y el Resumen es lo primero que se mira.

**El menú `⋮` pegado al título**, en la misma línea, en vez de anclado al borde
derecho de la pantalla a varios centímetros de lo que modifica.

**"Nueva tarea" en el encabezado de cada fase**, como ícono junto a editar y
reordenar. Antes cada fase dibujaba su propio botón alineado a la derecha: con
seis fases eran seis botones flotando. Cuando una fase **no tiene ninguna
tarea**, el estado vacío sí ofrece el botón con texto, que es donde hace falta
que se vea.

**Las métricas de la fase al grupo derecho.** El nombre de la fase quedó solo
como ancla de la sección; el conteo de tareas, las horas y la cobertura se
agruparon a la derecha con las acciones. Antes competían con el título en la
misma línea.

**La descripción de la fase, oculta por completo** detrás de un botón "Ver
descripción". Es contexto, no contenido: visible mete un párrafo entre el nombre
de la fase y sus tareas, cada vez que se recorre el proyecto. Para eso
`CollapsibleMarkdown` tiene un modo `hidden`, distinto del recorte con
difuminado que usa la descripción del proyecto —ahí sí conviene ver el arranque.

**El total de tareas pasó al Resumen.** El encabezado dice "Tareas" y el número
vive con el resto de los agregados del proyecto, en vez de repetir una cuenta en
un título.

## Fases como bloques

Cada fase es un **recuadro con fondo propio** y su cuerpo sobre el fondo de la
tarjeta. Sin eso, el nombre de la fase y sus tareas se leían al mismo nivel y no
se veía dónde terminaba una y empezaba la siguiente.

Las fases **se colapsan** con el mismo chevrón a la izquierda que usan las
tareas, y arriba hay **Desplegar todo / Colapsar todo**. Se guarda lo cerrado y
no lo abierto, así una fase nueva aparece desplegada sin tocar nada.

La sección **"Sin fase"** recibe el mismo tratamiento —recuadro y chevrón— y
entra en el colapsar todo, porque a los fines de recorrer el proyecto se
comporta como una fase más.

La tarjeta se llama **"Fases"**: lo que lista son fases, y el total de tareas ya
vive en el Resumen.

---

# Alta y edición de tarea

## Fechas: planificado vs. real

Cuatro campos, con los mismos nombres que ya usa el proyecto:

| Campo | Columna | Quién la llena |
|---|---|---|
| Inicio planificado | `startDate` | a mano |
| Fin planificado | `dueDate` | a mano |
| **Inicio real** | `actualStart` | el dominio, al pasar a EN PROGRESO |
| **Fin real** | `actualEnd` | el dominio, al COMPLETAR |

Las dos reales se muestran **deshabilitadas**: si se pudieran escribir a mano,
"cuánto tardó de verdad" dejaría de ser un dato medido.

Dos detalles del ciclo:

- **El inicio real se sella una sola vez.** Si la tarea vuelve a "no iniciado" y
  arranca de nuevo, sigue valiendo cuándo empezó de verdad.
- **Al reabrir una tarea completada, el fin real se borra**: la tarea no
  terminó.

Con esto la tarea tiene tres pares de fechas y cada uno responde algo distinto:
`baseline*` lo comprometido, `startDate`/`dueDate` el plan vigente, y
`actual*` lo que efectivamente pasó.

## Horas utilizadas, derivadas

`spentHours` sale de los **días hábiles** entre el inicio real y el fin real, a
8 h por jornada (`workingHoursBetween` en `src/lib/business.ts`). No son horas de
reloj: una tarea que arranca un viernes y cierra el lunes no consumió 72 horas.
Abrir y cerrar el mismo día cuenta una jornada, para que no dé cero.

Es una aproximación —no sabe de feriados ni de dedicación parcial— y por eso el
campo queda visible pero fuera del formulario.

## Lo que salió del formulario

| Campo | Por qué |
|---|---|
| Estado (al crear) | Toda tarea nueva arranca sin iniciar: si naciera en progreso, sus fechas reales quedarían sin sellar |
| Avance | Sale de las subtareas cerradas |
| Horas utilizadas | Las deriva el cambio de estado |
| Horas / semana | Fuera de alcance por ahora |
| Colaboradores | El responsable alcanza |

`progressManual` sigue existiendo y el dominio lo respeta, pero ya no hay forma
de activarlo desde el formulario.

## Criterios de aceptación, uno por renglón

Antes era un textarea libre, y de ahí salían criterios que después **no se
podían tildar** porque nadie escribía las viñetas. Ahora cada renglón es un
criterio y el campo que viaja al servidor se arma en formato de checklist de
Markdown (`- [ ] ...`), el mismo que lee el detalle.

Al editar se preserva cuáles estaban cumplidos, y Enter agrega el renglón
siguiente en vez de enviar el formulario.

## El listado de tareas

**Las fechas van en columnas** de ancho fijo (inicio y fin planificados),
alineadas a la derecha y en cifras tabulares. Antes iban apiladas junto al
responsable en una sola línea, así que no se podían comparar entre filas —que es
para lo que sirve verlas en un listado—. El fin lleva el tinte de vencimiento y,
en el tooltip, el fin real cuando existe.

**El estado no se cambia desde el listado**: se muestra como badge. Se mueve en
el Kanban, que es donde el cambio tiene contexto y donde pasar una tarea a
bloqueada pide el motivo.

> Consecuencia a tener en cuenta: el Kanban arranca filtrado por el sprint en
> curso, así que para cambiarle el estado a una tarea del backlog hay que
> elegir "Backlog sin sprint" en el selector.

## Columnas del listado

El listado de tareas tiene encabezado y cinco columnas de ancho fijo:
**Responsable · Est. · Inicio · Fin · Prioridad · Avance · Estado**. El
responsable salió de la línea de abajo del título y la estimación es nueva.

Con cinco columnas los números dejan de explicarse solos, así que hay una fila
de encabezado. Usa **exactamente los mismos anchos** que la fila de datos: si se
cambia uno hay que cambiar el otro.

## El detalle de proyecto pasa a una columna

El **Resumen es una banda en el encabezado**: avance con barra arriba, después
una grilla de métricas —tareas, horas, responsable, presupuesto, las cuatro
fechas— y abajo los badges de riesgos/bloqueos/hitos con la última
actualización. Como tarjeta lateral quedaba a la altura de las fases y había que
scrollear para ver el estado del proyecto.

Se quitaron las tarjetas **Equipo** y **Enlaces y evidencias**. Con eso la
columna derecha quedó vacía, así que el detalle pasó de dos columnas a una: el
listado de fases ocupa todo el ancho, que es lo que más lo necesita ahora que
tiene cinco columnas.

Ojo: la administración de miembros del proyecto y de adjuntos **ya no tiene
entrada en la UI**. Los datos siguen en base y las acciones existen; si se
necesitan, hay que darles otro lugar.

---

# Listado global de tareas

Quedó alineado con el listado del proyecto y el Kanban:

**Columnas nuevas**: Fase, Sprint y Est. (horas estimadas).

**Filtros nuevos**: sprint (con "Backlog sin sprint", igual que el Kanban) y
**Sin fase**, que es el atajo para encontrar las tareas que quedaron sin fase y
reubicarlas. El de fase aparece **sólo con un proyecto elegido**: los nombres de
fase se repiten entre proyectos y una lista global sería ambigua.

**Las subtareas se marcan.** Se listan planas junto a las tareas raíz, así que
llevan `↳` y la línea "subtarea de …". Sin eso se leían como tareas
independientes y el trabajo aparecía contado dos veces.

**El motivo del bloqueo se ve** en la fila, con el mismo candado que el Kanban.

**El título abre el detalle**, como en las otras dos vistas. El botón "Editar"
lleva al proyecto en vez de abrir el formulario: editar necesita las fases del
proyecto y la lista de usuarios, y cargarlas por cada fila de la página para algo
que casi nunca se hace desde acá no se paga.

**Atrasada pasa a ámbar**, tanto en la fecha como en el badge de días. Estaba en
rojo, que en el Kanban significa bloqueada — dos significados para el mismo
color se pisan.
