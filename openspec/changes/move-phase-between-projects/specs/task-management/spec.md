## ADDED Requirements

### Requirement: Una fase mal ubicada se puede corregir

El sistema DEBE (MUST) permitir mover una fase a otro proyecto del mismo roadmap
llevándose su trabajo, y NO DEBE (MUST NOT) permitir moverla a un proyecto de otro
roadmap.

#### Scenario: Mover una fase

- **WHEN** se mueve una fase a otro proyecto del mismo roadmap
- **THEN** la fase pasa a ese proyecto conservando su identidad y su descripción

#### Scenario: El trabajo se muda con ella

- **WHEN** la fase tiene tareas
- **THEN** esas tareas y todo lo que cuelgue de ellas quedan en el proyecto nuevo,
  sin que ninguna quede apuntando a un proyecto distinto del de su fase

#### Scenario: Los dos proyectos quedan al día

- **WHEN** se mueve una fase con horas estimadas
- **THEN** el proyecto de origen deja de contarlas y el de destino las cuenta

#### Scenario: No cruza de roadmap

- **WHEN** se intenta mover una fase a un proyecto de otro roadmap
- **THEN** el sistema lo impide, porque cambiaría de dueño el trabajo

#### Scenario: Queda constancia

- **WHEN** se mueve una fase
- **THEN** la auditoría registra quién la movió, de qué proyecto y a cuál
