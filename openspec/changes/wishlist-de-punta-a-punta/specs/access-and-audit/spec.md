## MODIFIED Requirements

### Requirement: Permisos por rol global

El sistema DEBE (MUST) resolver cada acción con **un solo eje**: el rol global de
la persona, acotado por su alcance.

Los roles globales son **Administrador**, **Technical Lead**, **Developer** y
**Stakeholder**.

- El **Administrador** puede todo y no tiene techo de alcance.
- El **Technical Lead** conduce el trabajo de su tribu: crea y modifica roadmaps,
  proyectos, fases, hitos y tareas, carga la capacidad de su gente, prioriza los
  pedidos que le llegan, **abre y cierra la ronda de demanda de su tribu, la reabre
  dejando dicho por qué, y pide la propuesta de estimación de un pedido**.
- El **Developer** trabaja sobre las tareas de su tribu —las crea, las modifica y
  les cambia el estado—, comenta, adjunta **y estima en las sesiones de su tribu**.
  NO DEBE (MUST NOT) crear roadmaps ni proyectos, **ni cerrar o reabrir una ronda**.
- El **Stakeholder** consulta y NO DEBE (MUST NOT) modificar el trabajo: ni
  tareas, ni proyectos, ni prioridades, **ni estimaciones**.

La pertenencia a un proyecto NO DEBE (MUST NOT) otorgar ni quitar permisos.
Registra quién trabaja en qué —para asignar y para avisar—, y nada más.

#### Scenario: Acción sin permiso

- **WHEN** alguien intenta una acción que su rol no habilita
- **THEN** el sistema la rechaza antes de tocar la base

#### Scenario: La autorización no depende de la sesión

- **WHEN** un proceso sin sesión —un script o el servidor MCP— necesita autorizar
- **THEN** usa las mismas reglas que la aplicación, con la persona resuelta contra
  la base

#### Scenario: El Stakeholder mira y no toca

- **WHEN** un Stakeholder intenta modificar una tarea, un proyecto o una prioridad
- **THEN** el sistema lo rechaza

#### Scenario: Pedir no es modificar

- **WHEN** un Stakeholder da de alta un pedido en el embudo de demanda
- **THEN** el sistema lo permite, porque un pedido es una solicitud para que otro
  la priorice y no una modificación del plan
- **AND** es la única escritura que ese rol conserva

#### Scenario: El Stakeholder no estima

- **WHEN** un Stakeholder intenta votar en una sesión de estimación
- **THEN** el sistema lo rechaza, porque estimar es comprometer trabajo

#### Scenario: Cerrar la carga es de quien conduce

- **WHEN** un Developer intenta cerrar o reabrir la ronda de demanda de su tribu
- **THEN** el sistema lo rechaza, aunque sea su tribu

#### Scenario: Reabrir deja rastro

- **WHEN** un Technical Lead reabre una ronda cerrada de su tribu
- **THEN** el sistema se lo permite exigiéndole el motivo, y guarda quién reabrió,
  cuándo y por qué

#### Scenario: El Developer estima

- **WHEN** un Developer registra su estimación en una sesión de su tribu
- **THEN** el sistema lo permite, y la auditoría registra quién estimó

#### Scenario: El Technical Lead abre el contenedor de su trabajo

- **WHEN** un Technical Lead crea un roadmap o un proyecto dentro de su tribu
- **THEN** el sistema lo permite, sin pedir intervención de la administración

#### Scenario: El Developer no crea contenedores

- **WHEN** un Developer intenta crear un roadmap o un proyecto
- **THEN** el sistema lo rechaza, aunque sea la tribu donde trabaja

#### Scenario: El Developer trabaja sobre tareas que no abrió

- **WHEN** un Developer modifica una tarea de su tribu que no es suya
- **THEN** el sistema lo permite, y la auditoría registra quién la cambió

#### Scenario: La pertenencia al proyecto no mueve la aguja

- **WHEN** dos personas del mismo rol intentan la misma acción sobre el mismo
  proyecto, y sólo una figura como integrante
- **THEN** el sistema responde lo mismo a las dos

#### Scenario: Quién conduce un squad

- **WHEN** se pregunta quién conduce un squad
- **THEN** la respuesta son sus integrantes con rol Technical Lead, que pueden ser
  ninguno o varios, y no un responsable único declarado aparte
