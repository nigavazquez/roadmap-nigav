# Sprint Planning Specification

## Purpose

Define a qué período pertenece cada tarea y cómo se decide: la numeración de los
sprints, la derivación automática a partir de la fecha fin, y cuándo esa
decisión pasa a ser manual. Es lo que permite que el tablero y la capacidad
hablen de un período concreto en vez de un montón indistinto de trabajo.

## Requirements

### Requirement: Numeración por año

El sistema DEBE (MUST) numerar los sprints dentro de cada año y por squad, en vez
de arrastrar una numeración continua.

#### Scenario: Nombre visible

- **WHEN** se muestra un sprint
- **THEN** se lo identifica como "Sprint <número> · <año>"

#### Scenario: Unicidad

- **WHEN** se intenta crear dos sprints con el mismo número y año en un squad
- **THEN** el sistema lo impide

### Requirement: El sprint sale de la fecha fin

El sistema DEBE (MUST) asignar a cada tarea el sprint cuyo rango contiene su
fecha fin, salvo que alguien lo haya fijado a mano.

#### Scenario: Derivación al guardar

- **WHEN** se crea o edita una tarea con fecha fin dentro de un sprint
- **THEN** la tarea queda en ese sprint sin que nadie lo elija

#### Scenario: Mover la fecha mueve la tarea

- **WHEN** la fecha fin de una tarea no fijada pasa al rango de otro sprint
- **THEN** la tarea se mueve a ese sprint

#### Scenario: Sin fecha fin no hay sprint

- **WHEN** una tarea no tiene fecha fin, o la tiene fuera de todo sprint cargado
- **THEN** la tarea queda en el backlog

### Requirement: Fijar el sprint a mano

El sistema DEBE (MUST) permitir elegir el sprint explícitamente, y en ese caso las
fechas dejan de moverlo hasta que se vuelva a "automático".

#### Scenario: El pin gana sobre las fechas

- **WHEN** una tarea tiene el sprint fijado y su fecha fin cae en otro
- **THEN** la tarea permanece en el sprint fijado

#### Scenario: El pin sobrevive a una edición

- **WHEN** se edita cualquier otro campo de una tarea con sprint fijado
- **THEN** el sprint no cambia

#### Scenario: Volver a automático

- **WHEN** alguien elige "automático" en el selector de sprint
- **THEN** el sprint vuelve a depender de la fecha fin

#### Scenario: El campo vacío significa automático

- **WHEN** se muestra una tarea cuyo sprint lo puso la derivación
- **THEN** el selector aparece en "automático" y se informa a qué sprint cayó
- **AND** no se preselecciona ese sprint, que la fijaría en el primer guardado

### Requirement: Los sprints no cruzan squads

El sistema DEBE (MUST) limitar los sprints elegibles y derivables a los del squad
dueño del proyecto.

#### Scenario: Sprint ajeno rechazado

- **WHEN** alguien intenta fijar un sprint de otro squad
- **THEN** el sistema lo rechaza con un error de validación

#### Scenario: La derivación tampoco cruza

- **WHEN** un sprint de otro squad cubre la fecha fin de la tarea
- **THEN** la derivación lo ignora

### Requirement: Filtrado por período

El sistema DEBE (MUST) permitir ver el trabajo por sprint, incluido el backlog, y
arrancar por defecto en el sprint en curso.

#### Scenario: Default

- **WHEN** alguien abre el tablero sin elegir sprint
- **THEN** ve el sprint en curso
- **AND** si hoy no cae en ninguno, ve todo en vez de una pantalla vacía
