## MODIFIED Requirements

### Requirement: La tarea muestra su historial

El sistema DEBE (MUST) mostrar sobre cada tarea el registro de sus cambios, con
quién los hizo, y expresado en lenguaje de la aplicación en vez del nombre del
campo.

Cuando un cambio de estado declara el día en que ocurrió, el historial DEBE
(MUST) mostrar ese día además del de su registro, de modo que una carga tardía
se distinga de un cambio de opinión.

#### Scenario: Cambio de estado

- **WHEN** se consulta el historial de una tarea que cambió de estado
- **THEN** se ve quién lo cambió, cuándo, y de qué valor a cuál

#### Scenario: Cambio hecho por un proceso

- **WHEN** una entrada del historial no tiene una persona detrás
- **THEN** se muestra como hecha por un proceso, en vez de atribuirla a alguien

#### Scenario: Un hecho registrado tarde

- **WHEN** se consulta el historial de una tarea cuyo cambio de estado declaró
  un día anterior al de su registro
- **THEN** se ven las dos fechas, la del hecho y la del registro

#### Scenario: Un hecho registrado el mismo día

- **WHEN** un cambio de estado no declaró ningún día
- **THEN** el historial muestra una sola fecha, sin sugerir que hubo demora
