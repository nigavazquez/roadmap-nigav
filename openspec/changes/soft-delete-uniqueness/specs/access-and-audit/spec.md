## MODIFIED Requirements

### Requirement: Borrado lógico

El sistema DEBE (MUST) marcar los registros como eliminados en vez de borrarlos, y
excluirlos de las lecturas. Un registro excluido de las lecturas NO DEBE
(MUST NOT) impedir crear otro con la misma identidad.

#### Scenario: Eliminar

- **WHEN** se elimina un registro con soporte de borrado lógico
- **THEN** queda marcado con su fecha de eliminación y deja de aparecer

#### Scenario: Relaciones anidadas

- **WHEN** una consulta trae relaciones a-muchos
- **THEN** los registros eliminados tampoco aparecen dentro de esas relaciones ni
  en sus conteos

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

#### Scenario: Nada invisible bloquea

- **WHEN** la aplicación rechaza una creación por identidad repetida
- **THEN** el registro que la ocupa es uno que quien la intentó puede ver

## ADDED Requirements

### Requirement: Un rechazo por identidad repetida explica dónde mirar

El sistema DEBE (MUST) decir qué registro ocupa la identidad cuando rechaza una
creación por repetida, y cuando ese registro está eliminado DEBE (MUST) decirlo
en vez de remitir a una pantalla donde no aparece.

#### Scenario: Ocupada por algo visible

- **WHEN** la identidad la ocupa un registro que quien intenta la creación puede
  ver
- **THEN** la aplicación lo señala y dice desde dónde gestionarlo

#### Scenario: Ocupada por algo eliminado

- **WHEN** la identidad la ocupa un registro eliminado
- **THEN** la aplicación dice que fue eliminado y por eso no aparece, y explica
  que corresponde restaurarlo en vez de crear otro

#### Scenario: Volver a importar restaura

- **WHEN** un importador vuelve a encontrar en el origen algo que fue eliminado
- **THEN** lo restaura en vez de crear un segundo registro

#### Scenario: Importar es re-ejecutable

- **WHEN** un importador corre por tercera vez sobre el mismo origen
- **THEN** la cantidad de registros no cambia respecto de la segunda

### Requirement: Borrar configuración sin dependientes es definitivo

El sistema DEBE (MUST) borrar de verdad las entidades de configuración cuando nada
depende de ellas, en vez de conservarlas marcadas.

#### Scenario: Sin dependientes

- **WHEN** se elimina una entidad de configuración y ningún registro la referencia
- **THEN** se borra de verdad, y su identidad queda libre de inmediato

#### Scenario: Con dependientes

- **WHEN** se intenta eliminar una entidad de configuración que algo referencia
- **THEN** el sistema lo impide indicando cuántos registros dependen de ella

#### Scenario: Queda constancia

- **WHEN** se borra de verdad una entidad de configuración
- **THEN** la auditoría registra quién lo hizo y qué borró, aunque la fila ya no
  exista
