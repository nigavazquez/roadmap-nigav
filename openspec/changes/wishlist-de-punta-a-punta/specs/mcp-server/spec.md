## ADDED Requirements

### Requirement: El asistente avisa antes de duplicar un pedido

El servidor MCP DEBE (MUST) buscar pedidos parecidos antes de dar de alta uno nuevo
en una ronda, y NO DEBE (MUST NOT) escribir mientras haya candidatos parecidos sin
que quien pide lo haya confirmado.

Es la diferencia entre una puerta de entrada y un embudo: cargar por conversación es
justamente donde nadie mira si el pedido ya está, y la planilla de la que viene este
proceso tiene el mismo pedido escrito hasta cuatro veces.

#### Scenario: Pedido parecido a uno existente

- **WHEN** se intenta dar de alta un pedido parecido a otro de la ronda abierta de
  esa tribu
- **THEN** el servidor no lo crea, y devuelve los pedidos parecidos con su
  identificador y su título

#### Scenario: Confirmación explícita

- **WHEN** quien pide confirma que el pedido no es un duplicado
- **THEN** el servidor lo crea, aunque haya parecidos

#### Scenario: Sin parecidos

- **WHEN** no hay ningún pedido parecido
- **THEN** el servidor lo crea sin pedir confirmación

#### Scenario: La comparación es dentro de la tribu

- **WHEN** existe un pedido parecido pero en la ronda de otra tribu
- **THEN** no se lo ofrece como duplicado, porque el mismo problema en dos tribus
  son dos trabajos distintos

### Requirement: El asistente opera el embudo dentro de su alcance

El servidor MCP DEBE (MUST) exponer la lectura de las rondas y sus pedidos acotada a
las tribus de quien pregunta, y DEBE (MUST) resolver el alta y la curación con las
mismas reglas de permiso que la aplicación.

#### Scenario: Lectura acotada

- **WHEN** un asistente lista los pedidos sin indicar tribu
- **THEN** recibe únicamente los de las tribus de su alcance

#### Scenario: Tribu ajena

- **WHEN** un asistente pide explícitamente los pedidos de una tribu fuera de su
  alcance
- **THEN** recibe una respuesta vacía, no un error, porque un error confirmaría que
  hay demanda ahí

#### Scenario: Alta sobre una ronda cerrada

- **WHEN** un asistente intenta dar de alta un pedido en una tribu cuya ronda está
  cerrada
- **THEN** el servidor lo rechaza con un mensaje que dice que la carga está cerrada
