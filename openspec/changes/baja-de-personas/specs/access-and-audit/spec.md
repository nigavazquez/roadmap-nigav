## ADDED Requirements

### Requirement: La baja de una persona no deja trabajo huérfano

Dar de baja a una persona DEBE (MUST) resolver, en el mismo acto, el trabajo
vigente que estaba a su nombre. El sistema NO DEBE (MUST NOT) completar la baja
dejando trabajo apuntando a alguien que ya no participa.

Se distinguen tres tratamientos según haya o no algo que decidir:

- **Se pregunta** por lo que tiene a cargo: los proyectos, roadmaps, pedidos,
  bloqueos abiertos y KPIs de los que es dueño, y las tareas sin terminar que
  tiene asignadas. Cada ítem se reasigna a otra persona o se deja explícitamente
  sin responsable.
- **Se resuelve sin preguntar** lo que no es una decisión: sus credenciales de
  acceso para asistentes quedan revocadas, su capacidad declarada en sprints que
  no terminaron se elimina, y sus membresías de proyecto se dan de baja.
- **No se toca** lo que es historia: comentarios, bitácora e historial quedan a su
  nombre.

El inventario abarca el trabajo **vigente**, no todo lo que la persona tocó
alguna vez.

#### Scenario: Lo que queda sin dueño se muestra antes de confirmar

- **WHEN** se da de baja a alguien que es dueño de trabajo vigente o tiene tareas
  sin terminar asignadas
- **THEN** el sistema enumera esos ítems y pide resolverlos antes de aplicar la
  baja

#### Scenario: El dueño cuenta aunque la base no lo declare

- **WHEN** una cosa guarda a su responsable sin que sea una clave foránea, como
  los bloqueos y los KPIs
- **THEN** entra al inventario igual, porque que la base no lo declare no lo hace
  menos huérfano

#### Scenario: Baja sin trabajo encima

- **WHEN** se da de baja a alguien que no tiene trabajo vigente a su nombre
- **THEN** la baja se aplica sin pedir nada

#### Scenario: Dejar algo sin responsable es una respuesta

- **WHEN** quien da la baja decide que un ítem quede sin responsable
- **THEN** el sistema lo acepta, porque no tener dueño declarado es distinto de
  tener uno que no existe

#### Scenario: El acceso se revoca sin preguntar

- **WHEN** se da de baja a alguien que tiene credenciales de acceso para
  asistentes
- **THEN** el sistema las revoca como parte de la baja, sin ofrecer conservarlas

#### Scenario: La capacidad se libera

- **WHEN** se da de baja a alguien con horas declaradas en sprints que no
  terminaron
- **THEN** esas horas dejan de contar, porque quien no está no tiene
  disponibilidad
- **AND** los sprints ya cerrados no se tocan, porque son un registro de lo que
  pasó

#### Scenario: El historial no cambia de manos

- **WHEN** se reasigna el trabajo de una persona dada de baja
- **THEN** sus comentarios, su bitácora y su rastro en el historial siguen a su
  nombre

#### Scenario: Una baja es un solo evento

- **WHEN** una baja reasigna varios ítems
- **THEN** la auditoría registra la baja con el resumen de lo que se movió, y no
  cada reasignación como un cambio suelto

#### Scenario: La baja no se aplica a medias

- **WHEN** algo falla mientras se aplica el plan de reasignación
- **THEN** no se aplica nada: la persona sigue activa y su trabajo sin mover

#### Scenario: El inventario quedó viejo

- **WHEN** el trabajo de la persona cambió entre que se mostró el inventario y se
  confirmó la baja
- **THEN** el sistema rechaza el plan y vuelve a mostrar el inventario, en vez de
  aplicarlo sobre datos que ya no son

#### Scenario: Volver no devuelve el trabajo

- **WHEN** se reactiva a una persona que había sido dada de baja
- **THEN** vuelve sin el trabajo que se reasignó, y se le asigna como a cualquiera
