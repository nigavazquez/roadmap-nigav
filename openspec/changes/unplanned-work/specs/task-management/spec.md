## ADDED Requirements

### Requirement: El trabajo que no estaba planificado se distingue

El sistema DEBE (MUST) señalar el trabajo creado después de que el roadmap
comprometió su plan, en el proyecto, la fase y la tarea, y DEBE (MUST) derivarlo en
vez de pedir que alguien lo declare.

#### Scenario: Trabajo comprometido

- **WHEN** un proyecto, una fase o una tarea se crearon antes de que el roadmap
  comprometiera su plan
- **THEN** no se los señala

#### Scenario: Trabajo que llegó después

- **WHEN** un proyecto, una fase o una tarea se crearon después de ese momento
- **THEN** se los señala como no planificados, en el listado, el tablero y la línea
  de tiempo

#### Scenario: Nadie lo declara

- **WHEN** alguien crea trabajo
- **THEN** no se le pide indicar si estaba planificado

#### Scenario: Plan que nunca se comprometió

- **WHEN** el roadmap sigue en borrador
- **THEN** su trabajo no se señala, porque sin plan comprometido la pregunta no
  tiene respuesta

#### Scenario: Proporción del período

- **WHEN** se consulta un período
- **THEN** se puede saber qué parte de su trabajo no estaba planificada

### Requirement: El momento del compromiso se registra una vez

El sistema DEBE (MUST) registrar cuándo el plan de un roadmap dejó de ser un
borrador, y NO DEBE (MUST NOT) permitir que ese momento se reescriba.

#### Scenario: Salir de borrador

- **WHEN** un roadmap deja de estar en borrador
- **THEN** queda registrado el instante, y ése es su plan comprometido

#### Scenario: Volver a borrador

- **WHEN** un roadmap vuelve a borrador y sale otra vez
- **THEN** conserva el momento original, porque reescribirlo borraría lo que la
  señal existe para mostrar

### Requirement: El bug es una clase de trabajo con severidad propia

El sistema DEBE (MUST) admitir el arreglo de defectos como una clase de trabajo, y
DEBE (MUST) pedirle una severidad que describa qué le pasa a quien lo sufre,
distinta de la prioridad que decide el área.

#### Scenario: Severidad obligatoria en un bug

- **WHEN** se registra trabajo de clase bug
- **THEN** hay que indicar su severidad

#### Scenario: Severidad sólo en un bug

- **WHEN** el trabajo no es de clase bug
- **THEN** no admite severidad

#### Scenario: Severidad y prioridad son independientes

- **WHEN** un bug tiene severidad alta
- **THEN** su prioridad puede ser cualquiera, y ninguna de las dos determina a la
  otra

#### Scenario: Estimación de un arreglo

- **WHEN** se estima trabajo de clase bug con asistencia
- **THEN** se le aplica su propio factor, y no el de construir algo nuevo

#### Scenario: Cuánto se fue en arreglar

- **WHEN** se consulta un período
- **THEN** se puede saber qué parte de su trabajo fue arreglar defectos
