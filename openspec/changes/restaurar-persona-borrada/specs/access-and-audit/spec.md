## ADDED Requirements

### Requirement: Borrar a una persona del padrón se confirma y tiene vuelta

El sistema DEBE (MUST) pedir confirmación antes de borrar a una persona del
padrón, y explicar en esa confirmación que su historial sigue siendo suyo y que
su correo queda reservado. Borrar sigue siendo un borrado lógico y sólo se ofrece
sobre alguien inactivo.

El sistema DEBE (MUST) permitir a un administrador restaurar a una persona
borrada desde el alta, cuando invita su correo. Restaurar le saca la marca de
eliminada y le aplica el nombre, el rol, el squad y los proyectos del formulario,
como haría el alta, y la deja activa. El sistema NO DEBE (MUST NOT) crear una
segunda persona con ese correo.

#### Scenario: Borrar pide confirmación

- **WHEN** un administrador elige borrar a una persona inactiva
- **THEN** el sistema le muestra qué pasa —sale del padrón y de los selectores, su
  historial sigue siendo suyo, el correo queda reservado y se recupera desde el
  alta— y no borra hasta que confirme

#### Scenario: Cancelar el borrado

- **WHEN** el administrador cancela la confirmación
- **THEN** la persona sigue en el padrón, inactiva, sin cambios

#### Scenario: El alta encuentra a una persona borrada

- **WHEN** un administrador invita un correo que pertenece a una persona borrada
- **THEN** el sistema no la crea de nuevo
- **AND** le dice a quién pertenece el correo y le ofrece restaurarla con los datos
  del formulario

#### Scenario: Restaurar con otro nombre

- **WHEN** el nombre del formulario no coincide con el que tenía la persona borrada
- **THEN** el sistema avisa, antes de restaurar, el nombre que tenía y el que va a
  tener

#### Scenario: Restaurar

- **WHEN** el administrador confirma la restauración
- **THEN** la persona vuelve al padrón, activa, con el nombre, el rol, el squad y
  los proyectos del formulario
- **AND** si el formulario no trae nombre, conserva el que tenía
- **AND** su historial anterior sigue apuntando a ella

#### Scenario: La restauración queda auditada

- **WHEN** se restaura a una persona
- **THEN** queda una entrada de auditoría de restauración con el actor, el nombre
  anterior y el nuevo
- **AND** los cambios de rol y de squad quedan auditados como cualquier otro cambio
  de rol o de squad

#### Scenario: Sólo el administrador

- **WHEN** alguien que no es administrador intenta borrar o restaurar a una persona
- **THEN** el sistema lo rechaza

### Requirement: El nombre de una persona se corrige sin recrearla

El sistema DEBE (MUST) permitir a un administrador cambiar el nombre de una
persona del padrón. El nombre NO DEBE (MUST NOT) quedar vacío, y el cambio DEBE
(MUST) quedar auditado con el valor anterior y el nuevo.

#### Scenario: Corregir el nombre

- **WHEN** un administrador cambia el nombre de una persona en el padrón
- **THEN** el padrón y los selectores muestran el nombre nuevo
- **AND** queda una entrada de auditoría con el actor y ambos valores

#### Scenario: Nombre vacío

- **WHEN** un administrador intenta dejar el nombre vacío
- **THEN** el sistema lo rechaza y el nombre no cambia

#### Scenario: El ingreso no lo pisa

- **WHEN** una persona con el nombre corregido ingresa con su cuenta de Google
- **THEN** conserva el nombre que le dio el administrador
