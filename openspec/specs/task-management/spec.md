# Task Management Specification

## Purpose

Define cómo se estructura, se estima y avanza el trabajo: la jerarquía desde el
roadmap hasta la subtarea, qué datos carga una persona y cuáles deriva el
dominio, y qué transiciones de estado están permitidas. Es la capacidad sobre la
que se apoyan el tablero, el Gantt y la capacidad del equipo.
## Requirements
### Requirement: Jerarquía del trabajo

El sistema DEBE (MUST) organizar el trabajo en cinco niveles —Roadmap → Proyecto
→ Fase → Tarea → Subtarea— donde la subtarea es el nivel hoja.

#### Scenario: Una tarea de primer nivel necesita fase

- **WHEN** alguien crea una tarea sin `parentId` y sin fase
- **THEN** el sistema rechaza la creación indicando que elija una fase
- **AND** si el proyecto no tiene fases, le indica que cree una primero

#### Scenario: La subtarea hereda la fase de su padre

- **WHEN** se crea o edita una subtarea
- **THEN** el sistema le asigna la fase de la tarea padre
- **AND** no ofrece elegir una fase distinta

### Requirement: Un solo nivel de subtarea

El sistema DEBE (MUST) admitir exactamente un nivel de subtarea y un máximo de
ocho subtareas por tarea.

#### Scenario: No se puede colgar una subtarea de otra

- **WHEN** alguien intenta crear una subtarea cuyo padre ya es subtarea
- **THEN** el sistema la rechaza indicando que es el último nivel

#### Scenario: Mover un subárbol que no entra

- **WHEN** se intenta colgar como subtarea una tarea que ya tiene subtareas
- **THEN** el sistema la rechaza explicando que el árbol admite un solo nivel

#### Scenario: Tope de ocho hermanas

- **WHEN** una tarea ya tiene ocho subtareas y se intenta agregar otra
- **THEN** el sistema la rechaza indicando el máximo
- **AND** la interfaz no ofrece el botón de agregar subtarea en el nivel hoja

### Requirement: El avance se deriva, no se declara

El sistema DEBE (MUST) calcular el avance de una tarea con subtareas a partir de
las subtareas cerradas sobre las no canceladas, y propagarlo hacia el proyecto y
el roadmap.

#### Scenario: Cerrar una subtarea sube el avance del padre

- **WHEN** una de las dos subtareas de una tarea pasa a COMPLETADA
- **THEN** el avance de la tarea padre pasa a 50
- **AND** el avance del proyecto se recalcula

#### Scenario: El formulario no pide avance

- **WHEN** alguien crea o edita una tarea
- **THEN** el formulario no ofrece cargar el avance

### Requirement: El estado del proyecto sigue al de su trabajo

El sistema DEBE (MUST) pasar un proyecto a COMPLETADO cuando todas sus tareas no
canceladas están completadas, y devolverlo a EN CURSO si deja de ser así.

La condición es el **estado** de las tareas y no el porcentaje de avance: el
avance de una tarea sin subtareas se puede declarar a mano, así que un 100 % no
prueba que el trabajo esté hecho.

#### Scenario: Se cierra la última tarea

- **WHEN** la última tarea abierta de un proyecto pasa a COMPLETADA
- **THEN** el proyecto pasa a COMPLETADO
- **AND** la transición queda registrada en la auditoría sin actor, porque la
  derivó el sistema

#### Scenario: Al proyecto cerrado le entra trabajo

- **WHEN** un proyecto completado recibe una tarea nueva, o se reabre una suya
- **THEN** el proyecto vuelve a EN CURSO

#### Scenario: Un contenedor vacío no es un proyecto entregado

- **WHEN** un proyecto no tiene tareas, o tiene todas canceladas
- **THEN** el proyecto NO DEBE (MUST NOT) pasar a COMPLETADO

#### Scenario: Cancelar es una decisión sobre el proyecto

- **WHEN** se cierran las tareas de un proyecto CANCELADO
- **THEN** el proyecto sigue CANCELADO

### Requirement: Las fechas reales las sella el cambio de estado

El sistema DEBE (MUST) registrar cuatro fechas por tarea: inicio y fin
planificados, que se cargan a mano, e inicio y fin reales, que escribe el
dominio al cambiar de estado y no son editables.

#### Scenario: Arranque real

- **WHEN** una tarea pasa a EN PROGRESO y no tiene inicio real
- **THEN** el sistema sella el inicio real con el momento del cambio

#### Scenario: Un reinicio no reescribe el arranque

- **WHEN** una tarea vuelve de EN PROGRESO a otro estado y luego regresa
- **THEN** el inicio real conserva la fecha del primer arranque

#### Scenario: Cierre real y horas utilizadas

- **WHEN** una tarea pasa a COMPLETADA
- **THEN** el sistema sella el fin real, lleva el avance a 100 y deriva las
  horas utilizadas de los días hábiles transcurridos

#### Scenario: Reabrir borra el cierre

- **WHEN** una tarea completada vuelve a un estado abierto
- **THEN** el fin real queda vacío, porque la tarea no terminó

### Requirement: El estado se cambia desde el tablero

El sistema DEBE (MUST) exponer el cambio de estado en el tablero Kanban y en el
servidor MCP, y mostrarlo como sólo lectura en el alta de tarea.

#### Scenario: Alta de tarea

- **WHEN** alguien crea una tarea
- **THEN** el estado es NO INICIADO y no es editable

#### Scenario: Listado de tareas

- **WHEN** se ven las tareas en un listado
- **THEN** el estado se muestra como dato y no como control editable

### Requirement: Bloquear exige motivo

El sistema DEBE (MUST) pedir el motivo al pasar una tarea a BLOQUEADA, y resolver
los bloqueos abiertos cuando la tarea sale de ese estado.

#### Scenario: Bloqueo con motivo

- **WHEN** alguien mueve una tarea a BLOQUEADA
- **THEN** el sistema pide una descripción antes de aplicar el cambio
- **AND** la deja visible en la tarjeta sin abrir la tarea

#### Scenario: Destrabe

- **WHEN** una tarea bloqueada pasa a cualquier otro estado
- **THEN** los bloqueos abiertos de esa tarea quedan resueltos

### Requirement: Criterios de aceptación como checklist

El sistema DEBE (MUST) guardar los criterios de aceptación como una lista de
verificación, uno por renglón, y permitir tildarlos desde el detalle de la tarea.

#### Scenario: Carga renglón por renglón

- **WHEN** alguien carga criterios en el formulario
- **THEN** los ingresa de a uno y se guardan como casillas sin tildar

#### Scenario: Tildar un criterio

- **WHEN** alguien tilda un criterio desde el detalle
- **THEN** el sistema persiste el cambio y devuelve la lista actualizada
- **AND** si el criterio ya estaba en ese estado, no lo reporta como error

### Requirement: Estimación manual y consumo derivado

El sistema DEBE (MUST) permitir cargar las horas estimadas a mano y derivar las
horas utilizadas del tiempo entre el arranque y el cierre reales.

#### Scenario: Horas utilizadas no editables

- **WHEN** alguien abre el formulario de una tarea
- **THEN** las horas utilizadas se muestran como dato derivado, no editable

### Requirement: Toda tarea tiene código propio

El sistema DEBE (MUST) asignarle a cada tarea, al crearla, un código propio con
la forma `CLAVE-N`, donde la clave es la del proyecto y `N` es una secuencia
dentro de ese proyecto. El código DEBE (MUST) ser único en todo el sistema y
DEBE (MUST) mostrarse donde la tarea se nombra: su ficha, el listado y la
tarjeta del tablero.

El código NO DEBE (MUST NOT) recalcularse después de asignado. Es lo único que
alguien puede copiar en un chat o decir en voz alta para referirse a una tarea:
el identificador interno es un cuid y el título cambia. Un código que se
reescribe solo no sirve para eso.

El código de una tarea NO DEBE (MUST NOT) escribirse en la columna del sistema
de origen: esa columna es la clave con la que el importador reconcilia lo que ya
cargó.

#### Scenario: Alta de tarea

- **WHEN** alguien crea una tarea en un proyecto cuya clave es `PLAT` y que ya
  tiene once tareas
- **THEN** la tarea queda con el código `PLAT-12`
- **AND** el código se muestra en su ficha

#### Scenario: El código no se mueve

- **WHEN** una tarea con código cambia de proyecto, o el proyecto cambia de clave
- **THEN** la tarea conserva el código con el que fue creada

#### Scenario: Dos altas al mismo tiempo

- **WHEN** se crean dos tareas del mismo proyecto simultáneamente
- **THEN** reciben códigos distintos

#### Scenario: Nada queda sin número

- **WHEN** una tarea se crea por cualquiera de los caminos de alta del sistema,
  incluida la importación
- **THEN** recibe su código igual

#### Scenario: Una tarea importada tiene los dos números

- **WHEN** se abre una tarea que vino de un sistema externo
- **THEN** se muestra su código propio como el número de la tarea
- **AND** el número del sistema de origen se muestra como procedencia, con su
  enlace, sin ocupar el lugar del código propio

### Requirement: El proyecto tiene una clave corta

El sistema DEBE (MUST) darle a cada proyecto una clave de 2 a 8 caracteres
alfanuméricos en mayúscula, única entre los proyectos no eliminados, y DEBE
(MUST) sugerirla a partir del nombre al crear el proyecto.

El sistema DEBE (MUST) permitir corregir la clave, y DEBE (MUST) advertir que las
tareas ya creadas conservan el prefijo anterior.

#### Scenario: Sugerencia al crear

- **WHEN** alguien crea un proyecto llamado "Plataforma de Datos"
- **THEN** el formulario propone una clave derivada de ese nombre
- **AND** la persona puede reemplazarla

#### Scenario: Clave tomada

- **WHEN** la clave propuesta ya la usa otro proyecto vivo
- **THEN** el sistema propone una libre en vez de fallar

#### Scenario: Clave inválida

- **WHEN** alguien escribe una clave con espacios, símbolos o de un solo carácter
- **THEN** el sistema la rechaza indicando el formato esperado

#### Scenario: Proyecto sin clave

- **WHEN** hay que asignarle código a una tarea de un proyecto que no tiene clave
- **THEN** el sistema le deriva y le guarda una antes de asignar el código, en vez
  de dejar la tarea sin número

### Requirement: Las etiquetas describen el trabajo fuera de la jerarquía

El sistema DEBE (MUST) permitir asociarle etiquetas de texto libre a una tarea, y
DEBE (MUST) mantener el catálogo de etiquetas por squad.

Quien tiene permiso de escritura sobre la tarea DEBE (MUST) poder crear una
etiqueta escribiéndola, sin pasar por una administración previa, y el sistema
DEBE (MUST) ofrecerle las etiquetas que ya existen en su alcance mientras
escribe.

El sistema DEBE (MUST) tratar como una sola etiqueta a los nombres que difieren
sólo en mayúsculas, acentos o espacios repetidos, y DEBE (MUST) conservar para
mostrar la forma con la que se escribió la primera vez.

El sistema DEBE (MUST) admitir hasta diez etiquetas por tarea y hasta cuarenta
caracteres por nombre.

#### Scenario: Etiquetar escribiendo

- **WHEN** alguien con permiso de escritura escribe una etiqueta que no existe
- **THEN** la etiqueta queda creada en el catálogo de su squad y aplicada a la
  tarea

#### Scenario: Autocompletado

- **WHEN** alguien empieza a escribir una etiqueta
- **THEN** el sistema le ofrece las que ya existen en su alcance, las más usadas
  primero

#### Scenario: La misma etiqueta escrita distinto

- **WHEN** una tarea se etiqueta con `Deuda Técnica` y otra con `deuda tecnica`
- **THEN** las dos quedan con la misma etiqueta
- **AND** se muestra con la forma con la que se la escribió por primera vez

#### Scenario: Quitar una etiqueta

- **WHEN** alguien con permiso quita una etiqueta de una tarea
- **THEN** la tarea deja de tenerla y la etiqueta sigue existiendo en el catálogo

#### Scenario: Sólo lectura no etiqueta

- **WHEN** alguien sin permiso de escritura sobre la tarea intenta agregar o
  quitar una etiqueta
- **THEN** el sistema lo rechaza

#### Scenario: Tope por tarea

- **WHEN** una tarea ya tiene diez etiquetas y se intenta agregar otra
- **THEN** el sistema lo rechaza indicando el máximo

#### Scenario: Catálogo acotado al alcance

- **WHEN** alguien despliega el autocompletado
- **THEN** no se le ofrecen etiquetas de squads fuera de su alcance

#### Scenario: Lo puesto se sigue viendo

- **WHEN** una tarea etiquetada pasa a un proyecto de otro squad
- **THEN** sus etiquetas se siguen mostrando, porque son lo que la tarea dice
- **AND** el autocompletado y el filtro siguen ofreciendo el catálogo del alcance
  de quien mira

### Requirement: El trabajo se puede recortar por etiqueta

El sistema DEBE (MUST) permitir filtrar el listado de tareas por una etiqueta, y
DEBE (MUST) mantener ese recorte en la dirección, como el resto de los filtros.

#### Scenario: Filtrar por etiqueta

- **WHEN** se filtra el listado por una etiqueta
- **THEN** se ven sólo las tareas que la tienen

#### Scenario: Link compartible

- **WHEN** alguien copia la dirección de un listado filtrado por etiqueta
- **THEN** quien la abra ve el mismo recorte

### Requirement: Tamaño por atención humana

El sistema DEBE (MUST) permitir asignar a cada tarea un tamaño S, M o L, que mide
la atención humana que pide: S menos de un día de foco, M de uno a tres días, L más
de tres. El tamaño es opcional y el sistema NO DEBE (MUST NOT) asignarlo por
defecto.

#### Scenario: Editar el tamaño

- **WHEN** alguien con permiso de edición elige un tamaño en el formulario o en el
  panel de la tarea
- **THEN** la tarea queda con ese tamaño, y se puede volver a dejar sin tamaño

### Requirement: Tipo de trabajo editable

El sistema DEBE (MUST) permitir elegir el tipo de trabajo de una tarea, incluido
KTLO (soporte, incidentes y parches), y NO DEBE (MUST NOT) borrar el tipo de
trabajo de una tarea cuando se la edita sin tocar ese campo.

#### Scenario: Edición que no toca el tipo

- **WHEN** se edita otro campo de una tarea que vino del import con un tipo de
  trabajo
- **THEN** la tarea conserva su tipo de trabajo

### Requirement: El proyecto declara su período de compromiso

El sistema DEBE (MUST) permitir asignar a cada proyecto un período de compromiso,
que es el trimestre en que el squad se compromete a trabajarlo. El período es
opcional y el sistema NO DEBE (MUST NOT) asignarlo por defecto ni derivarlo de
ninguna fecha.

El período NO DEBE (MUST NOT) restringir ni modificar nada más: no mueve las
fechas del proyecto, no cambia el sprint de sus tareas, no mueve el proyecto de
roadmap y no tiene que coincidir con el período del roadmap ni con las fechas
del proyecto.

#### Scenario: Elegir el período

- **WHEN** alguien con permiso de edición elige un trimestre en el formulario
  del proyecto
- **THEN** el proyecto queda con ese período, y se puede volver a dejar sin
  período

#### Scenario: El período no depende de la fecha fin

- **WHEN** un proyecto con período Q4 2026 tiene fecha fin planificada en 2027
- **THEN** el sistema acepta el guardado y el período sigue siendo Q4 2026

#### Scenario: Edición que no toca el período

- **WHEN** se edita otro campo de un proyecto que tiene período
- **THEN** el proyecto conserva su período

#### Scenario: Período mal formado rechazado

- **WHEN** se intenta guardar un período que no es un trimestre reconocible,
  como "Q4 2026" o "2026-Q5"
- **THEN** el sistema lo rechaza con un error de validación

#### Scenario: La base no admite un período a medias

- **WHEN** se intenta escribir el tipo del período sin su rango, o el rango sin
  su tipo, por cualquier camino
- **THEN** la base lo rechaza

### Requirement: Los proyectos se recortan por período de compromiso

El sistema DEBE (MUST) mostrar el período de compromiso en la lista de proyectos
y DEBE (MUST) permitir filtrarla por un trimestre o por "sin período".

#### Scenario: Filtrar por trimestre

- **WHEN** alguien filtra la lista de proyectos por Q1 2027
- **THEN** ve sólo los proyectos con ese período, sin importar a qué roadmap
  pertenecen

#### Scenario: Filtrar los que no tienen período

- **WHEN** alguien filtra por "sin período"
- **THEN** ve los proyectos que todavía no declararon uno

