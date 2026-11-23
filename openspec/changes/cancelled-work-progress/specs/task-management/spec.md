## ADDED Requirements

### Requirement: Lo cancelado no cuenta para el avance

El sistema NO DEBE (MUST NOT) incluir el trabajo cancelado al derivar el avance ni
las fechas de lo que lo contiene, y DEBE (MUST) conservar el avance que ese
trabajo tenía.

#### Scenario: Todo lo vivo terminado

- **WHEN** un proyecto tiene tareas canceladas y todas las demás completadas
- **THEN** su avance es del cien por ciento

#### Scenario: El promedio es sobre lo vivo

- **WHEN** se deriva el avance de un proyecto
- **THEN** se promedian sólo las tareas que no están canceladas

#### Scenario: Un proyecto cancelado no arrastra su roadmap

- **WHEN** se deriva el avance de un roadmap
- **THEN** los proyectos cancelados no entran en el promedio

#### Scenario: La línea de tiempo tampoco

- **WHEN** una tarea cancelada tiene la fecha fin más lejana del proyecto
- **THEN** no estira la fecha fin derivada

#### Scenario: Las horas por hacer tampoco

- **WHEN** se agregan las horas estimadas de un proyecto o una fase
- **THEN** las de las tareas canceladas no se cuentan, porque no se van a hacer

#### Scenario: Las horas gastadas sí quedan

- **WHEN** una tarea cancelada tenía horas gastadas
- **THEN** siguen contando, porque ese tiempo se gastó igual

#### Scenario: Queda el registro

- **WHEN** se cancela una tarea que iba por la mitad
- **THEN** conserva su avance, porque dice hasta dónde se llegó

#### Scenario: Nada vivo que medir

- **WHEN** todas las tareas de un proyecto están canceladas
- **THEN** su avance es cero, en vez del promedio de lo que se decidió no hacer
