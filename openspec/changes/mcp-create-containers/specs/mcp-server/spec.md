## MODIFIED Requirements

### Requirement: Superficie acotada

El servidor MCP DEBE (MUST) exponer lectura y edición del trabajo, y no exponer
operaciones de borrado. La superficie DEBE (MUST) alcanzar para crear trabajo de
punta a punta —el contenedor y lo que va adentro— sin necesidad de la interfaz.

#### Scenario: Personas por email

- **WHEN** una operación necesita indicar una persona
- **THEN** se la identifica por su correo, no por un identificador interno

#### Scenario: Lecturas distinguibles

- **WHEN** un cliente inspecciona las herramientas disponibles
- **THEN** las de sólo lectura están marcadas como tales

#### Scenario: Armar el contenedor

- **WHEN** hace falta trabajo nuevo y todavía no existe dónde ponerlo
- **THEN** se puede crear el proyecto y sus fases desde el servidor, sin abrir la
  aplicación

#### Scenario: El ciclo cierra

- **WHEN** se crea un proyecto y sus fases desde el servidor
- **THEN** consultar ese proyecto devuelve las fases con su identificador, que es
  lo que hace falta para colgarles tareas

#### Scenario: Contenedor fuera de alcance

- **WHEN** se intenta crear un proyecto en un roadmap fuera del alcance de lectura
  de quien opera
- **THEN** se responde como inexistente, igual que en las lecturas
