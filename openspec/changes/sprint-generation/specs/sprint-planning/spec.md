## ADDED Requirements

### Requirement: Los sprints de un período se pueden crear

El sistema DEBE (MUST) permitir crear los sprints de un año completo para un
squad, con la cadencia del equipo, sin depender de una importación.

#### Scenario: Año completo

- **WHEN** se generan los sprints de un año para un squad
- **THEN** quedan creados los del año entero, consecutivos y sin huecos entre uno
  y el siguiente

#### Scenario: Un sprint pertenece al año en que empieza

- **WHEN** un sprint arranca en un año y termina en el siguiente
- **THEN** pertenece al año en que empieza

#### Scenario: Generar dos veces no cambia nada

- **WHEN** se generan los sprints de un año que ya está generado
- **THEN** no se crea ni se modifica ninguno, y el sistema lo informa

### Requirement: Generar no rompe la numeración existente

El sistema DEBE (MUST) alinear los sprints que genera con los que el squad ya
tiene en ese año, en vez de renumerar desde el calendario.

#### Scenario: Squad con sprints importados

- **WHEN** se generan los sprints de un año en un squad que ya tiene algunos
  importados
- **THEN** los generados continúan esa misma serie, y los importados conservan su
  número y sus fechas

#### Scenario: Una sola numeración por año

- **WHEN** se listan los sprints de un squad en un año
- **THEN** no hay dos con el mismo número

### Requirement: Eliminar un sprint no deja trabajo huérfano

El sistema DEBE (MUST) impedir eliminar un sprint que tenga trabajo o capacidad
cargada.

#### Scenario: Con tareas

- **WHEN** se intenta eliminar un sprint que tiene tareas
- **THEN** el sistema lo impide indicando cuántas son

#### Scenario: Con capacidad declarada

- **WHEN** se intenta eliminar un sprint con horas cargadas por persona
- **THEN** el sistema lo impide

#### Scenario: Vacío

- **WHEN** se elimina un sprint sin tareas ni capacidad
- **THEN** se elimina
