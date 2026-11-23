## MODIFIED Requirements

### Requirement: Numeración por año

El sistema DEBE (MUST) numerar los sprints dentro de cada año, en un único
calendario para toda el área, en vez de arrastrar una numeración continua o de
llevar un calendario por squad.

#### Scenario: Nombre visible

- **WHEN** se muestra un sprint
- **THEN** se lo identifica como "Sprint <número> · <año>"

#### Scenario: Unicidad

- **WHEN** se intenta crear dos sprints con el mismo número y año
- **THEN** el sistema lo impide, sin importar de qué squad venga el pedido

#### Scenario: Generación por año

- **WHEN** se genera el calendario de un año
- **THEN** se generan los sprints una sola vez y quedan disponibles para todos
  los squads

#### Scenario: Regenerar no duplica

- **WHEN** se vuelve a generar un año que ya tiene sprints
- **THEN** se completan los que falten sin alterar los existentes ni renumerarlos

## REMOVED Requirements

### Requirement: Los sprints no cruzan squads

**Reason**: El sprint deja de pertenecer a un squad. Que la tarea de un squad y
la de otro caigan en el mismo sprint es ahora el comportamiento buscado: es lo
que permite mirar un período y ver todo lo que ocurre en él.

**Migration**: El acotamiento por squad no desaparece, se mueve: las consultas
que filtraban por "sprints de mi squad" filtran ahora por "tareas de mi squad".
La capacidad y la cobertura de un squad siguen contando sólo su propio trabajo.
