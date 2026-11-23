## MODIFIED Requirements

### Requirement: Borrado lógico

El sistema DEBE (MUST) marcar los registros como eliminados en vez de borrarlos, y
excluirlos de las lecturas. Al eliminar un registro DEBE (MUST) marcar también lo
que dependía de él y no puede existir por su cuenta, y NO DEBE (MUST NOT) alterar
la fecha de eliminación de lo que ya estaba eliminado. Un registro excluido de las
lecturas NO DEBE (MUST NOT) impedir crear otro con la misma identidad, y cuando por
algún motivo lo impida, el sistema NO DEBE (MUST NOT) justificar el rechazo
señalando un registro que quien lo intentó no puede ver.

#### Scenario: Eliminar

- **WHEN** se elimina un registro con soporte de borrado lógico
- **THEN** queda marcado con su fecha de eliminación y deja de aparecer

#### Scenario: Relaciones anidadas

- **WHEN** una consulta trae relaciones a-muchos
- **THEN** los registros eliminados tampoco aparecen dentro de esas relaciones ni
  en sus conteos

#### Scenario: Lo que colgaba también deja de aparecer

- **WHEN** se elimina un proyecto
- **THEN** sus fases, tareas, hitos, riesgos, bloqueos, KPIs y comentarios dejan de
  aparecer en cualquier vista, incluidas aquellas donde se los lista sin pasar por
  el proyecto

#### Scenario: La cascada llega hasta abajo

- **WHEN** se elimina un roadmap
- **THEN** sus proyectos y el trabajo de cada uno dejan de aparecer, cualquiera sea
  la profundidad

#### Scenario: Fuera de la planificación del período

- **WHEN** se elimina un proyecto con tareas estimadas
- **THEN** sus horas dejan de contar en la capacidad y en el backlog del squad

#### Scenario: La cascada atraviesa lo ya eliminado

- **WHEN** se elimina un registro cuyo hijo ya estaba eliminado, y ese hijo tiene
  descendientes que siguen apareciendo
- **THEN** esos descendientes dejan de aparecer, y el hijo conserva su propia
  fecha de eliminación

#### Scenario: Lo ya eliminado conserva su fecha

- **WHEN** se elimina un registro que tenía descendientes ya eliminados antes
- **THEN** esos descendientes conservan su propia fecha de eliminación

#### Scenario: Lo que sobrevive al padre

- **WHEN** se elimina un registro del que dependen otros que la base declara que
  deben sobrevivirlo
- **THEN** esos otros no se marcan, y quedan sin referencia al eliminado

#### Scenario: La identidad se libera al eliminar

- **WHEN** se elimina un registro y después se crea otro con la misma identidad
  —el mismo nombre, el mismo período—
- **THEN** la creación funciona

#### Scenario: Dos vigentes siguen sin poder existir

- **WHEN** se intenta crear un registro con la identidad de otro que sí está
  visible
- **THEN** el sistema lo impide

#### Scenario: El correo de una persona no se libera

- **WHEN** se elimina una persona y después se intenta dar de alta a otra con su
  mismo correo
- **THEN** el sistema lo impide, porque el correo identifica la sesión y un
  segundo registro partiría en dos el historial de una misma persona
