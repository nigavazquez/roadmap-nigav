## ADDED Requirements

### Requirement: Borrar a una persona del padrón sin borrar su rastro

El sistema DEBE (MUST) permitir borrar a una persona del padrón, y esa acción NO
DEBE (MUST NOT) alterar a quién se le atribuye el trabajo que hizo ni liberar su
correo.

Desactivar y borrar responden a cosas distintas. Se desactiva a quien dejó de
trabajar acá pero sigue siendo parte de la historia reciente y puede volver. Se
borra lo que no tiene por qué seguir en la lista: un alta equivocada, una
persona que nunca llegó a usar el sistema, alguien que se fue hace tiempo.

Lo que se borra es **su presencia en el padrón**, no su rastro. Sus comentarios,
lo que creó, lo que cerró y lo que tiene asignado siguen siendo suyos.

#### Scenario: Se va del padrón

- **WHEN** se borra a una persona
- **THEN** deja de aparecer en el padrón y en los selectores de responsable

#### Scenario: El trabajo sigue siendo suyo

- **WHEN** se consulta el historial o un comentario de una persona borrada
- **THEN** se sigue mostrando a su nombre, no como hecho por un proceso

#### Scenario: El correo no se libera

- **WHEN** se intenta dar de alta a alguien con el correo de una persona borrada
- **THEN** el sistema lo trata como la misma persona y no crea una segunda

#### Scenario: Queda auditado

- **WHEN** se borra a una persona
- **THEN** queda una entrada de auditoría con el actor
