## ADDED Requirements

### Requirement: Borrar una plantilla que nunca se usó

El sistema DEBE (MUST) permitir borrar una plantilla del catálogo **sólo cuando
ningún proyecto nació de ella**, y NO DEBE (MUST NOT) permitirlo en ningún otro
caso.

La definición de una plantilla es lo que explica de qué están hechos los
proyectos que salieron de ella. Mientras exista uno, esa definición hace falta
aunque la plantilla ya no se ofrezca: para eso está retirarla. Borrar es para lo
que nunca llegó a usarse — una prueba, un borrador, un nombre equivocado.

El borrado es lógico: la plantilla desaparece del catálogo y su nombre queda
libre para una nueva.

#### Scenario: Plantilla sin proyectos

- **WHEN** se borra una plantilla de la que no nació ningún proyecto
- **THEN** desaparece del catálogo de su tribu
- **AND** su nombre queda disponible para una plantilla nueva

#### Scenario: Plantilla con proyectos

- **WHEN** se intenta borrar una plantilla de la que nació al menos un proyecto
- **THEN** el sistema lo rechaza explicando que la única salida es retirarla
- **AND** la plantilla queda como estaba

#### Scenario: Quién puede

- **WHEN** alguien sin permiso para administrar plantillas intenta borrar una
- **THEN** la aplicación no le ofrece la acción

#### Scenario: Queda auditado

- **WHEN** se borra una plantilla
- **THEN** queda una entrada de auditoría con el actor y la plantilla afectada
