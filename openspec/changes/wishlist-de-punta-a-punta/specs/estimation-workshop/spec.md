## ADDED Requirements

### Requirement: Estimar lo decide quien conduce la tribu

El sistema DEBE (MUST) reservar a quien conduce la tribu el disparo de una
propuesta de estimación, y NO DEBE (MUST NOT) exigir que la ronda esté cerrada ni
ordenada para pedirla.

Lo exigía. El argumento era bueno —estimar algo que todavía puede cambiar es
trabajo que se tira— pero ataba dos actos que no tienen por qué ir juntos:
cerrar vuelve inmutable la ronda entera, y nadie debería cerrar la carga sólo
para poder estimar un pedido. El riesgo se informa donde se ve, que es en la
pantalla del pedido.

#### Scenario: Estimación pedida

- **WHEN** quien conduce la tribu pide la estimación de un pedido
- **THEN** el trabajo queda encolado y su situación es visible mientras corre

#### Scenario: Estimar con la ronda abierta

- **WHEN** se pide la estimación de un pedido cuya ronda todavía admite cambios
- **THEN** el sistema lo permite, y advierte que el pedido puede cambiar después
  de estimado

#### Scenario: Quien no conduce la tribu

- **WHEN** alguien sin la conducción de la tribu intenta pedir una estimación
- **THEN** el sistema lo rechaza

### Requirement: La propuesta dice en qué se apoyó

El sistema DEBE (MUST) registrar, para cada tarea propuesta, las fuentes concretas
que la sostienen, y DEBE (MUST) declarar qué fuentes no tuvieron nada que aportar.

#### Scenario: Propuesta con respaldo

- **WHEN** el agente propone una tarea
- **THEN** quedan registradas las referencias que la sostienen, y se pueden ver
  junto a la tarea propuesta

#### Scenario: Fuente sin material

- **WHEN** no hay transcripción de reuniones para el pedido que se está estimando
- **THEN** la propuesta lo dice explícitamente

#### Scenario: Sin ninguna fuente disponible

- **WHEN** ninguna de las fuentes devuelve material
- **THEN** el sistema informa que no hubo contexto, y NO propone un desglose
  inventado

### Requirement: La estimación propuesta queda reservada

El sistema NO DEBE (MUST NOT) mostrar las horas propuestas por el agente antes de
que el equipo haya registrado las suyas.

#### Scenario: Antes de votar

- **WHEN** alguien abre una sesión de estimación todavía sin revelar
- **THEN** ve las tareas y subtareas propuestas, y no ve las horas que el agente
  propuso para ellas

#### Scenario: Después de revelar

- **WHEN** la sesión se revela
- **THEN** aparecen las horas del equipo y, recién entonces, las del agente

### Requirement: El equipo estima en horas

El sistema DEBE (MUST) registrar la estimación del equipo en horas, sobre cada tarea
o subtarea propuesta, y DEBE (MUST) ofrecer más de un método para llegar a ese
número.

#### Scenario: Voto por tarea

- **WHEN** una persona del equipo estima una tarea propuesta
- **THEN** su estimación queda registrada en horas, a su nombre

#### Scenario: Método de la sesión

- **WHEN** se abre una sesión de estimación
- **THEN** se elige con qué método se va a estimar, y el método queda registrado con
  la sesión

#### Scenario: Un voto por persona y por tarea

- **WHEN** una persona vota dos veces la misma tarea en la misma sesión
- **THEN** vale el último voto, y no se acumulan dos

### Requirement: La sesión avanza a la vista de todos

El sistema DEBE (MUST) reflejar el avance de una sesión de estimación en todos los
participantes sin que ninguno tenga que recargar, y NO DEBE (MUST NOT) filtrar el
voto de una persona a las demás antes de la revelación.

#### Scenario: Alguien vota

- **WHEN** una persona registra su voto
- **THEN** las demás ven que ya votó, y no ven cuánto votó

#### Scenario: Revelación

- **WHEN** la sesión se revela
- **THEN** todos los participantes ven los votos al mismo tiempo, sin recargar

#### Scenario: Se corta el canal

- **WHEN** un participante pierde la conexión en vivo
- **THEN** su pantalla se pone al día al recuperarla, sin perder votos

### Requirement: El número del equipo es el que queda

El sistema DEBE (MUST) guardar como estimación de la tarea la que acordó el equipo,
DEBE (MUST) conservar junto a ella la que había propuesto el agente, y DEBE (MUST)
exigir un motivo escrito cuando la diferencia entre ambas supera el umbral
configurado.

#### Scenario: Acuerdo dentro del umbral

- **WHEN** la estimación acordada está dentro del umbral respecto de la propuesta
- **THEN** la sesión se cierra sin pedir explicación

#### Scenario: Brecha grande

- **WHEN** la estimación acordada se aleja de la propuesta más allá del umbral
- **THEN** el sistema exige un motivo escrito para poder cerrar

#### Scenario: La propuesta no se pierde

- **WHEN** se consulta una tarea ya estimada
- **THEN** se ven las dos cifras —la del equipo y la del agente— y el motivo de la
  brecha si lo hubo

### Requirement: El pedido estimado se convierte en trabajo

El sistema DEBE (MUST) convertir un pedido con su estimación validada en trabajo
planificado, con sus horas y sus dependencias, y NO DEBE (MUST NOT) convertir dos
veces el mismo pedido.

#### Scenario: Conversión

- **WHEN** se convierte un pedido con la estimación cerrada
- **THEN** se crean las tareas y subtareas propuestas, con las horas acordadas, y el
  pedido queda vinculado al trabajo que originó

#### Scenario: Las dependencias viajan

- **WHEN** el pedido convertido dependía de otro pedido ya convertido
- **THEN** el trabajo creado queda relacionado con el del pedido del que dependía

#### Scenario: Conversión sin estimación cerrada

- **WHEN** se intenta convertir un pedido cuya sesión de estimación sigue abierta
- **THEN** el sistema lo rechaza

#### Scenario: Segunda conversión

- **WHEN** se intenta convertir un pedido ya convertido
- **THEN** el sistema lo rechaza y señala el trabajo que ya existe

### Requirement: Lo que cuesta cada propuesta queda registrado

El sistema DEBE (MUST) registrar el consumo de cada corrida del agente y DEBE (MUST)
permitir que una corrida falle sin dejar el pedido en un estado indefinido.

#### Scenario: Consumo registrado

- **WHEN** termina una corrida del agente
- **THEN** quedan registrados el modelo, lo consumido y el costo de esa corrida

#### Scenario: Corrida fallida

- **WHEN** una corrida del agente falla
- **THEN** el pedido vuelve a quedar disponible para estimar, con el error a la vista

#### Scenario: Corrida interrumpida

- **WHEN** el sistema se reinicia con una corrida a medias
- **THEN** esa corrida no queda colgada: se vuelve a encolar o se marca fallida
