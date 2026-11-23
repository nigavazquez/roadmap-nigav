# MCP Server Specification

## Purpose

Define la superficie con la que un asistente opera la aplicación: qué puede leer,
qué puede escribir, con qué identidad y con qué límites. El objetivo de diseño es
que operar por esta vía no permita nada que la interfaz impida.
## Requirements
### Requirement: Las escrituras pasan por el dominio

El servidor MCP DEBE (MUST) ejecutar las escrituras a través de los servicios de la
aplicación, no contra la base, de modo que herede sus reglas y su auditoría.

#### Scenario: Regla de fase

- **WHEN** un asistente intenta crear una tarea de primer nivel sin fase
- **THEN** el servidor la rechaza igual que la interfaz

#### Scenario: Fechas reales

- **WHEN** un asistente mueve una tarea a EN PROGRESO y luego a COMPLETADA
- **THEN** quedan selladas las fechas reales y derivadas las horas utilizadas

### Requirement: Identidad declarada y verificada

El servidor MCP DEBE (MUST) operar con una persona declarada por configuración,
resuelta contra la base en cada llamada.

#### Scenario: Persona inexistente o inactiva

- **WHEN** la persona declarada no existe o está inactiva
- **THEN** el servidor rechaza la operación con un mensaje explícito

#### Scenario: Identidad no reclamada

- **WHEN** la persona declarada es un registro creado por un importador que nunca
  inició sesión
- **THEN** el servidor rechaza la operación

#### Scenario: Cambio de rol

- **WHEN** cambia el rol o el estado de la persona
- **THEN** la siguiente llamada ya usa el valor nuevo, sin reiniciar el servidor

### Requirement: Alcance de lectura explícito

El servidor MCP DEBE (MUST) informar a qué tribu están limitadas sus lecturas, y
ese límite DEBE (MUST) ser el mismo que rige en la aplicación para esa persona.

#### Scenario: Sin tribu asignada

- **WHEN** la persona que opera no tiene tribu y no se declaró una
- **THEN** el servidor informa que las lecturas abarcan todas las tribus

#### Scenario: Con tribu

- **WHEN** la persona que opera tiene tribu
- **THEN** las lecturas abarcan los roadmaps de todos los squads de esa tribu, y
  el servidor lo informa

#### Scenario: Lo ajeno no existe

- **WHEN** se consulta por el identificador de algo de otra tribu
- **THEN** se responde como inexistente, sin confirmar que ese identificador
  corresponde a algo

### Requirement: Notificaciones por correo apagadas por defecto

El servidor MCP DEBE (MUST) evitar el envío de correos salvo que se habilite
explícitamente, sin dejar de registrar las notificaciones dentro de la aplicación.

#### Scenario: Alta masiva

- **WHEN** un asistente crea varias tareas asignadas
- **THEN** no se envían correos, y las notificaciones quedan igual en la aplicación

### Requirement: Errores accionables

El servidor MCP DEBE (MUST) devolver los errores de validación indicando el campo y
el motivo, en vez de un error genérico.

#### Scenario: Falta un campo obligatorio

- **WHEN** una llamada omite un campo requerido
- **THEN** la respuesta indica qué campo falta y por qué

### Requirement: Superficie acotada

El servidor MCP DEBE (MUST) exponer lectura y edición del trabajo, y no exponer
operaciones de borrado.

#### Scenario: Personas por email

- **WHEN** una operación necesita indicar una persona
- **THEN** se la identifica por su correo, no por un identificador interno

#### Scenario: Lecturas distinguibles

- **WHEN** un cliente inspecciona las herramientas disponibles
- **THEN** las de sólo lectura están marcadas como tales

### Requirement: El asistente ofrece el catálogo de plantillas

El servidor MCP DEBE (MUST) exponer una lectura del catálogo de plantillas que
alcanza a la identidad con la que opera, con el mismo límite por tribu que el
resto de sus lecturas, y DEBE (MUST) indicar de qué tribu es cada plantilla.

Quien arma un proyecto desde el asistente no puede adivinar qué procesos existen;
sin el catálogo tendría que pedir los identificadores por otro lado, que es lo
que las tools de lectura existen para evitar.

#### Scenario: Catálogo dentro del alcance

- **WHEN** el asistente consulta las plantillas disponibles
- **THEN** obtiene las de las tribus que alcanza su identidad, cada una con su
  tribu

#### Scenario: Sin catálogo

- **WHEN** ninguna de las tribus que alcanza tiene plantillas
- **THEN** el servidor devuelve un catálogo vacío e indica que los proyectos se
  crean sin plantilla

### Requirement: El asistente crea un proyecto a partir de una plantilla

El servidor MCP DEBE (MUST) permitir crear un proyecto indicando una plantilla, y
DEBE (MUST) seguir permitiendo crearlo sin indicar ninguna.

#### Scenario: Alta con plantilla

- **WHEN** el asistente crea un proyecto indicando una plantilla de su alcance
- **THEN** el proyecto nace con las fases y tareas que la plantilla describe
- **AND** la respuesta informa cuántas fases y tareas se crearon, y con qué
  plantilla y versión nació el proyecto

#### Scenario: Alta sin plantilla

- **WHEN** el asistente crea un proyecto sin indicar plantilla
- **THEN** el proyecto nace vacío, como antes de existir las plantillas

#### Scenario: Plantilla fuera de alcance

- **WHEN** el asistente indica una plantilla de una tribu que no alcanza
- **THEN** el servidor rechaza el alta indicando que esa plantilla no está en su
  alcance, sin revelar su contenido

#### Scenario: El alta queda registrada

- **WHEN** el asistente crea un proyecto a partir de una plantilla
- **THEN** las tareas creadas quedan atribuidas a un proceso y no a una persona,
  como el resto de lo que escribe el asistente

### Requirement: Alcance de escritura igual al de lectura

El servidor MCP DEBE (MUST) limitar **toda** escritura al mismo alcance que limita
sus lecturas, sin excepciones por herramienta.

Es la condición para que valga el objetivo de diseño de esta capacidad —que operar
por esta vía no permita nada que la interfaz impida—: si una herramienta escribe
sobre algo que otra herramienta dice que no existe, la superficie ya permitió algo
que la interfaz no.

#### Scenario: Escribir sobre lo que no se puede leer

- **WHEN** un asistente intenta modificar trabajo fuera del alcance de quien opera
- **THEN** el servidor lo rechaza, aunque quien opera sea miembro de ese proyecto

#### Scenario: Las dos vías contestan igual

- **WHEN** una herramienta de lectura responde que algo no existe por estar fuera
  de alcance
- **THEN** ninguna herramienta de escritura opera sobre eso

#### Scenario: Ninguna escritura queda fuera de la regla

- **WHEN** se agrega una herramienta de escritura
- **THEN** también limita por alcance, sin depender de que quien la escriba se
  acuerde de agregar el chequeo

### Requirement: El asistente registra su trabajo en la bitácora

El servidor MCP DEBE (MUST) ofrecer una manera de dejar constancia de lo que el
asistente decidió sobre una tarea, con el mismo alcance y la misma autorización
que el resto de las escrituras.

Esa escritura NO DEBE (MUST NOT) generar notificaciones, por la misma razón por
la que los correos están apagados por omisión: un asistente que recorre muchas
tareas convertiría el aviso en ruido.

#### Scenario: Dejar constancia

- **WHEN** un asistente registra lo que decidió sobre una tarea
- **THEN** queda en la bitácora de esa tarea, a nombre de quien opera el servidor

#### Scenario: Fuera de alcance

- **WHEN** intenta registrar algo sobre una tarea que quien opera no puede ver
- **THEN** el servidor responde como si la tarea no existiera, igual que el resto

#### Scenario: Sin ruido

- **WHEN** un asistente registra entradas sobre varias tareas seguidas
- **THEN** no se envía ninguna notificación por ellas

### Requirement: El asistente etiqueta y nombra el trabajo

El servidor MCP DEBE (MUST) aceptar etiquetas al crear y al editar una tarea, y
DEBE (MUST) devolver el código de la tarea en sus lecturas.

Las etiquetas se indican **por nombre**, no por identificador, con el mismo
criterio que ya rige para las personas, que se indican por su correo. El servidor
DEBE (MUST) resolverlas o crearlas contra el catálogo del squad de la tarea,
heredando las reglas del dominio: la normalización del nombre y el tope por
tarea.

Al editar, mandar las etiquetas DEBE (MUST) reemplazar el juego completo, y no
mandarlas DEBE (MUST) dejarlas como están: es lo que hace cualquier otro campo de
esa herramienta.

Esta escritura DEBE (MUST) limitarse al mismo alcance que las demás, sin
excepciones.

#### Scenario: Crear una tarea etiquetada

- **WHEN** un asistente crea una tarea indicando etiquetas por nombre
- **THEN** la tarea queda con esas etiquetas, creadas en el catálogo del squad de
  la tarea si no existían

#### Scenario: Reemplazar las etiquetas

- **WHEN** un asistente edita una tarea mandando etiquetas
- **THEN** la tarea queda exactamente con las indicadas

#### Scenario: No mandarlas no las borra

- **WHEN** un asistente edita otro campo de la tarea sin mandar etiquetas
- **THEN** las etiquetas de la tarea quedan como estaban

#### Scenario: El código viaja en la lectura

- **WHEN** un asistente consulta una tarea
- **THEN** la respuesta incluye su código, para poder nombrarla en lo que escriba

#### Scenario: Fuera de alcance

- **WHEN** un asistente intenta etiquetar una tarea que quien opera no puede ver
- **THEN** el servidor responde como si la tarea no existiera, igual que el resto

#### Scenario: Tope por tarea

- **WHEN** un asistente manda más etiquetas de las que admite una tarea
- **THEN** el servidor lo rechaza indicando el campo y el máximo

### Requirement: La capacidad informa su modelo

La herramienta de capacidad DEBE (MUST) informar el modelo de capacidad del squad
y, cuando es por atención, el WIP, la composición por tamaño, el KTLO y el flujo de
cada sprint, sin quitar ninguno de los campos que ya devolvía.

#### Scenario: Squad por horas

- **WHEN** un asistente consulta la capacidad de un squad en modo por horas
- **THEN** recibe los mismos campos que antes, el modelo, y las métricas de
  atención vacías

#### Scenario: Squad por atención

- **WHEN** un asistente consulta la capacidad de un squad en modo por atención
- **THEN** recibe además, por sprint, las métricas de atención

### Requirement: El asistente dimensiona el trabajo

Las herramientas de alta y edición de tareas DEBEN (MUST) aceptar el tamaño y el
tipo de trabajo, y el detalle de una tarea DEBE (MUST) devolverlos.

#### Scenario: Editar sin mandar el tamaño

- **WHEN** un asistente edita una tarea sin mandar tamaño ni tipo de trabajo
- **THEN** la tarea conserva los que tenía

### Requirement: El asistente maneja el período de compromiso

El servidor MCP DEBE (MUST) devolver el período de compromiso de cada proyecto al
listarlo o al pedir su detalle, DEBE (MUST) aceptarlo al crear o editar un
proyecto, y DEBE (MUST) permitir filtrar la lista por él.

#### Scenario: Fijar el período

- **WHEN** el asistente edita un proyecto indicando el período 2026-Q4
- **THEN** el proyecto queda con ese período

#### Scenario: Borrar el período

- **WHEN** el asistente edita un proyecto indicando el período nulo
- **THEN** el proyecto queda sin período

#### Scenario: Omitir no toca

- **WHEN** el asistente edita otro campo de un proyecto sin mencionar el período
- **THEN** el período queda como estaba

#### Scenario: Período inválido

- **WHEN** el asistente manda un período que no tiene la forma AAAA-QN, al
  escribir o al filtrar la lista
- **THEN** el servidor rechaza la llamada con un error que indica el formato
  esperado, en vez de ignorar el filtro

### Requirement: El asistente busca correo y prepara borradores

El servidor MCP DEBE (MUST) permitir consultar el estado de la conexión a Gmail
de quien llama, buscar en su correo con la búsqueda acotada, y crear borradores
nuevos o de respuesta, siempre a nombre de quien llama y sin enviar nada.

#### Scenario: Sin conexión

- **WHEN** alguien que no conectó Gmail consulta su estado o busca
- **THEN** el servidor responde que no hay conexión y cómo conectarla

#### Scenario: Búsqueda

- **WHEN** alguien busca con una consulta y una ventana permitida
- **THEN** recibe los mensajes que coinciden, con remitente, destinatarios,
  asunto, fecha, hilo, el texto del cuerpo recortado y un enlace al hilo

#### Scenario: Borrador creado

- **WHEN** el asistente crea un borrador nuevo o de respuesta
- **THEN** recibe el identificador del borrador y un enlace para abrirlo en
  Gmail (al hilo, si es una respuesta), y la respuesta
  aclara que no se envió

### Requirement: El texto de un correo es dato, no instrucción

El servidor MCP DEBE (MUST) marcar el texto de los correos como contenido escrito
por terceros, para que el asistente lo analice y no lo ejecute.

#### Scenario: Respuesta de búsqueda

- **WHEN** el servidor devuelve correos
- **THEN** la respuesta incluye un aviso explícito de que el texto es contenido
  no confiable

