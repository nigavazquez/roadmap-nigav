## ADDED Requirements

### Requirement: El servidor se alcanza sin copia local

El sistema DEBE (MUST) exponer la superficie del servidor MCP por red, de modo que
usarla no exija una copia del código, instalar dependencias ni alcanzar la base de
datos.

#### Scenario: Cliente sin copia del proyecto

- **WHEN** alguien configura un cliente contra la dirección del servidor
- **THEN** puede usar las herramientas sin haber clonado el proyecto ni tener
  credenciales de la base

#### Scenario: Modo local para desarrollo

- **WHEN** se levanta el servidor en una máquina de desarrollo
- **THEN** sigue funcionando el modo que arranca el proceso localmente, con la
  identidad declarada por configuración

#### Scenario: Sin credencial no hay superficie

- **WHEN** una llamada llega sin credencial válida
- **THEN** el servidor la rechaza sin revelar qué herramientas existen

### Requirement: El volumen de un cliente automatizado está acotado

El sistema DEBE (MUST) limitar cuántas llamadas atiende por identidad en una
ventana de tiempo, y DEBE (MUST) decirlo cuando rechaza por ese motivo.

#### Scenario: Ráfaga de llamadas

- **WHEN** una identidad supera el límite de llamadas de la ventana
- **THEN** el servidor rechaza indicando que es por volumen y cuándo se puede
  reintentar

#### Scenario: El límite no depende del cliente

- **WHEN** un cliente ignora el rechazo y sigue llamando
- **THEN** el límite se sigue aplicando, porque lo cuenta el servidor

## MODIFIED Requirements

### Requirement: Identidad declarada y verificada

El servidor MCP DEBE (MUST) resolver la identidad de quien opera en cada llamada:
por la sesión autenticada cuando se lo alcanza por red, y por configuración cuando
se lo levanta localmente. En los dos casos la persona se resuelve contra la base y
la autorización se evalúa con **su** rol.

#### Scenario: Persona inexistente o inactiva

- **WHEN** la persona que opera no existe o está inactiva
- **THEN** el servidor rechaza la operación con un mensaje explícito

#### Scenario: Identidad no reclamada

- **WHEN** la persona que opera es un registro creado por un importador que nunca
  inició sesión
- **THEN** el servidor rechaza la operación

#### Scenario: Cambio de rol

- **WHEN** cambia el rol o el estado de la persona
- **THEN** la siguiente llamada ya usa el valor nuevo, sin reiniciar el servidor

#### Scenario: Cada quien escribe con su nombre

- **WHEN** dos personas distintas escriben a través del servidor
- **THEN** cada cambio queda registrado a nombre de quien lo pidió, y no de una
  identidad compartida

#### Scenario: El rol de quien pide es el que manda

- **WHEN** alguien con permiso sólo de consulta intenta una operación de escritura
- **THEN** el servidor la rechaza por falta de permiso, aunque otra identidad sí
  pudiera hacerla

### Requirement: Alcance de lectura explícito

El servidor MCP DEBE (MUST) limitar **toda** consulta al alcance de quien opera, y
DEBE (MUST) informar cuál es ese alcance.

#### Scenario: Sin squad asignado

- **WHEN** la persona que opera no tiene squad y no se declaró uno
- **THEN** el servidor informa que las lecturas abarcan todos los squads

#### Scenario: Consulta por identificador

- **WHEN** alguien pide el detalle de algo que está fuera de su alcance, indicando
  su identificador
- **THEN** el servidor responde como si no existiera, en vez de devolver el
  contenido

#### Scenario: Ninguna consulta queda fuera de la regla

- **WHEN** se agrega una herramienta de lectura
- **THEN** también limita por alcance, sin excepciones por ser un detalle o un
  catálogo

### Requirement: Notificaciones por correo apagadas por defecto

El servidor MCP DEBE (MUST) evitar el envío de correos salvo que se habilite
explícitamente, sin dejar de registrar las notificaciones dentro de la aplicación.
La decisión DEBE (MUST) valer por llamada y no depender de cómo quedó configurado
el proceso.

#### Scenario: Alta masiva

- **WHEN** un asistente crea varias tareas asignadas
- **THEN** no se envían correos, y las notificaciones quedan igual en la aplicación

#### Scenario: Varias personas a la vez

- **WHEN** dos personas operan al mismo tiempo y una habilita el correo
- **THEN** eso no cambia el comportamiento de la otra
