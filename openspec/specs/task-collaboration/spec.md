# task-collaboration Specification

## Purpose
TBD - created by archiving change colaboracion-en-la-tarea. Update Purpose after archive.
## Requirements
### Requirement: Las personas conversan sobre la tarea

El sistema DEBE (MUST) permitir comentar una tarea, responder a un comentario y
mencionar a otra persona, y DEBE (MUST) avisarle a quien fue mencionado.

#### Scenario: Comentar

- **WHEN** alguien con permiso de escritura sobre la tarea escribe un comentario
- **THEN** queda publicado con su autor y su fecha, y visible para quien pueda
  ver la tarea

#### Scenario: Mencionar

- **WHEN** un comentario menciona a una persona
- **THEN** esa persona recibe una notificación con el comienzo del comentario

#### Scenario: Mención a alguien que no puede ver la tarea

- **WHEN** se menciona a alguien fuera del alcance de la tarea
- **THEN** no se le notifica, porque avisarle de trabajo que no puede ver no le
  sirve y sí le informa que existe

#### Scenario: Se puede mencionar a quien comparte el alcance

- **WHEN** se menciona a alguien que ve la tarea pero no es miembro de su proyecto
- **THEN** se le notifica igual, porque el trabajo cruza proyectos y exigir
  membresía dejaría la mención sin encontrar a casi nadie

#### Scenario: Responder

- **WHEN** alguien responde un comentario
- **THEN** la respuesta queda colgada de ese comentario y no suelta en el hilo

#### Scenario: Sólo lectura no comenta

- **WHEN** alguien sin permiso de escritura sobre la tarea intenta comentar
- **THEN** el sistema lo rechaza

### Requirement: El agente deja su rastro en la bitácora

El sistema DEBE (MUST) ofrecer sobre cada tarea un registro cronológico que
**sólo escribe el asistente**, separado de la conversación entre personas y del
historial de auditoría.

La bitácora DEBE (MUST) ser de sólo agregado: sus entradas NO DEBEN (MUST NOT)
poder editarse ni borrarse desde la aplicación. Es lo que la vuelve un registro:
uno que se puede corregir deja de servir para reconstruir qué pasó.

La bitácora NO DEBE (MUST NOT) generar notificaciones. Un asistente que recorre
muchas tareas dejaría un aviso por cada una, y el criterio es el mismo que ya
rige para los correos que manda el servidor MCP.

#### Scenario: El agente registra lo que hizo

- **WHEN** un asistente deja una entrada en la bitácora de una tarea
- **THEN** queda con su fecha y a nombre de la persona que opera el asistente
- **AND** admite texto con formato, para que entren links a lo que produjo

#### Scenario: Nadie la edita

- **WHEN** alguien intenta modificar o borrar una entrada de la bitácora desde la
  aplicación
- **THEN** no puede: la corrección es una entrada nueva que lo diga

#### Scenario: No interrumpe

- **WHEN** se escriben varias entradas de bitácora
- **THEN** no se envía ninguna notificación por ellas

#### Scenario: Distinta de la auditoría

- **WHEN** se consulta la bitácora
- **THEN** muestra lo que el asistente decidió y por qué, no un renglón por cada
  campo que cambió, que es lo que muestra el historial

### Requirement: La tarea muestra su historial

El sistema DEBE (MUST) mostrar sobre cada tarea el registro de sus cambios, con
quién los hizo, y expresado en lenguaje de la aplicación en vez del nombre del
campo.

#### Scenario: Cambio de estado

- **WHEN** se consulta el historial de una tarea que cambió de estado
- **THEN** se ve quién lo cambió, cuándo, y de qué valor a cuál

#### Scenario: Cambio hecho por un proceso

- **WHEN** una entrada del historial no tiene una persona detrás
- **THEN** se muestra como hecha por un proceso, en vez de atribuirla a alguien

### Requirement: Los adjuntos de una tarea son direcciones

El sistema DEBE (MUST) permitir asociar enlaces a una tarea, y DEBE (MUST)
decir en la interfaz que son enlaces y no archivos subidos.

#### Scenario: Sumar un enlace

- **WHEN** alguien con permiso agrega un enlace a la tarea
- **THEN** queda listado con su nombre y accesible desde la tarea

#### Scenario: No promete lo que no hace

- **WHEN** se consulta la sección de archivos de una tarea
- **THEN** dice que se agregan enlaces, en vez de ofrecer subir un archivo que el
  sistema no guarda

### Requirement: La tarea muestra con qué se relaciona

El sistema DEBE (MUST) mostrar sobre cada tarea su tarea padre y sus subtareas, y
NO DEBE (MUST NOT) anunciar relaciones que el modelo no representa.

El sistema DEBE (MUST) permitir **crear una subtarea desde ahí**, sin salir de la
tarea que se está mirando. Alcanza con el título: el resto se completa abriendo
la subtarea, que hereda la fase del padre. La subtarea se le ocurre a alguien
mirando la tarea, y hasta ahora el único camino era cerrar el panel, ir a la
pantalla del proyecto y buscar la fila en el árbol.

El alta desde la tarea DEBE (MUST) respetar las reglas de la jerarquía que ya
rigen: un solo nivel de subtarea y ocho hermanas como máximo. La interfaz NO DEBE
(MUST NOT) ofrecer el alta cuando la regla la va a rechazar.

#### Scenario: Padre y subtareas

- **WHEN** se consultan las relaciones de una tarea
- **THEN** se ve de qué tarea cuelga, si cuelga de alguna, y qué subtareas tiene

#### Scenario: Sin promesas vacías

- **WHEN** una relación todavía no existe en el sistema
- **THEN** la interfaz no la nombra, en vez de anunciarla como disponible

#### Scenario: Abrir una subtarea desde la tarea

- **WHEN** alguien con permiso de escritura escribe un título en las relaciones de
  una tarea y confirma
- **THEN** la subtarea queda creada, colgada de esa tarea y en la fase del padre
- **AND** aparece en la lista sin cerrar lo que se estaba mirando
- **AND** el avance de la tarea padre se recalcula

#### Scenario: No se ofrece sobre una subtarea

- **WHEN** se abren las relaciones de una subtarea
- **THEN** no se ofrece crear una subtarea, porque es el último nivel

#### Scenario: No se ofrece al llegar al tope

- **WHEN** se abren las relaciones de una tarea que ya tiene ocho subtareas
- **THEN** no se ofrece crear otra

#### Scenario: Sólo lectura no crea

- **WHEN** alguien sin permiso de escritura sobre la tarea abre sus relaciones
- **THEN** no se le ofrece crear una subtarea
