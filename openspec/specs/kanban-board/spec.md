# Kanban Board Specification

## Purpose

Define el tablero donde el equipo mueve el trabajo día a día: qué muestra cada
tarjeta, qué se puede arrastrar, qué se filtra y cómo se comunica el riesgo. Es
el único lugar de la interfaz donde se cambia el estado de una tarea.
## Requirements
### Requirement: Columnas por estado

El sistema DEBE (MUST) mostrar una columna por estado del flujo, con el conteo de
tarjetas de cada una.

#### Scenario: Conteo visible

- **WHEN** se abre el tablero
- **THEN** cada columna muestra cuántas tarjetas contiene

### Requirement: Arrastrar cambia el estado

El sistema DEBE (MUST) persistir el cambio de estado al soltar una tarjeta en otra
columna, y revertir la tarjeta si el guardado falla.

#### Scenario: Guardado optimista

- **WHEN** alguien suelta una tarjeta en otra columna
- **THEN** la tarjeta se mueve de inmediato y el cambio se guarda

#### Scenario: Falla del guardado

- **WHEN** el guardado falla
- **THEN** la tarjeta vuelve a su columna anterior y se muestra el error

#### Scenario: Bloquear pide motivo

- **WHEN** se suelta una tarjeta en la columna BLOQUEADA
- **THEN** la tarjeta no se mueve hasta que se confirme el motivo

### Requirement: Arrastrar y abrir son gestos distintos

El sistema DEBE (MUST) permitir arrastrar sólo desde el asa de la tarjeta, y abrir
el detalle al hacer clic en el título.

#### Scenario: Clic en el título

- **WHEN** alguien hace clic en el título de una tarjeta
- **THEN** se abre el detalle de la tarea en modo lectura, con un botón para editar

#### Scenario: Asa de arrastre

- **WHEN** alguien arrastra desde cualquier lugar que no sea el asa
- **THEN** la tarjeta no se mueve

### Requirement: El riesgo se ve sin abrir la tarjeta

El sistema DEBE (MUST) teñir la tarjeta completa según su situación y explicar los
colores en el propio tablero.

#### Scenario: Bloqueada

- **WHEN** una tarea está bloqueada
- **THEN** su tarjeta se tiñe de rojo suave y muestra el motivo del bloqueo

#### Scenario: Atrasada

- **WHEN** una tarea abierta pasó su fecha fin
- **THEN** su tarjeta se tiñe de ámbar y muestra cuántos días lleva de atraso

#### Scenario: Glosario

- **WHEN** se abre el tablero
- **THEN** se muestra qué significa cada color

### Requirement: Filtros compartibles

El sistema DEBE (MUST) ofrecer filtros por roadmap, sprint, proyecto, responsable
y **etiqueta**, y mantenerlos en la URL.

El selector de responsable DEBE (MUST) ofrecer primero a las personas del squad
del trabajo que se está mirando, bajo un encabezado con el nombre de ese squad, y
DEBE (MUST) dejar al resto de la organización accesible mediante la búsqueda. El
trabajo que cruza equipos existe: el resto se posterga, no se esconde.

El selector de etiqueta DEBE (MUST) ofrecer las etiquetas del alcance de quien
mira, y filtra por una a la vez.

#### Scenario: Filtro por responsable

- **WHEN** se filtra por una persona
- **THEN** se ven sólo sus tareas
- **AND** existe una opción explícita para ver el trabajo sin responsable

#### Scenario: Primero los del squad

- **WHEN** se abre el selector de responsable con un squad que tiene personas
  asignadas
- **THEN** se listan las de ese squad, bajo un encabezado con su nombre
- **AND** no se listan de entrada las personas de otros squads

#### Scenario: Alguien de afuera

- **WHEN** se busca por nombre a una persona que no pertenece al squad
- **THEN** aparece, agrupada aparte del squad, y se la puede elegir

#### Scenario: Squad sin personas asignadas

- **WHEN** el squad del trabajo que se mira no tiene ninguna persona asignada
- **THEN** el selector ofrece a todas las personas sin encabezado de grupo, en
  vez de quedar vacío
- **AND** la ausencia del encabezado es lo que indica que no se está priorizando
  a nadie

#### Scenario: Filtro por etiqueta

- **WHEN** se filtra el tablero por una etiqueta
- **THEN** se ven sólo las tarjetas de las tareas que la tienen

#### Scenario: Link compartible

- **WHEN** alguien copia la dirección de un tablero filtrado
- **THEN** quien la abra ve el mismo recorte

### Requirement: La tarjeta muestra el código y las etiquetas

El sistema DEBE (MUST) mostrar en cada tarjeta el código de la tarea y sus
etiquetas, sin que haya que abrirla.

Las etiquetas DEBEN (MUST) mostrarse en tono neutro, sin color propio. El color
de una tarjeta ya significa algo en este tablero —rojo es bloqueada, ámbar es
atrasada— y una etiqueta con color propio compite con esa lectura.

Cuando las etiquetas no entran, el sistema DEBE (MUST) mostrar cuántas quedaron
sin mostrar, en vez de recortarlas en silencio.

#### Scenario: Código en la tarjeta

- **WHEN** se abre el tablero
- **THEN** cada tarjeta muestra el código de su tarea

#### Scenario: Etiquetas en la tarjeta

- **WHEN** una tarea tiene etiquetas
- **THEN** su tarjeta las muestra en tono neutro

#### Scenario: Más etiquetas de las que entran

- **WHEN** una tarea tiene más etiquetas de las que caben en la tarjeta
- **THEN** la tarjeta indica cuántas más hay
