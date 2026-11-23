## MODIFIED Requirements

### Requirement: Superficie acotada

El servidor MCP DEBE (MUST) exponer lectura y edición del trabajo, y la
administración del padrón acotada a **el rol y el squad** de una persona. NO DEBE
(MUST NOT) exponer operaciones de borrado, ni el alta ni la baja de personas.

El alta reserva un correo que después no se libera; la baja obliga a resolver el
trabajo que queda sin dueño, ítem por ítem. Las dos son decisiones que piden una
pantalla, no un parámetro.

#### Scenario: Personas por email

- **WHEN** una operación necesita indicar una persona
- **THEN** se la identifica por su correo, no por un identificador interno

#### Scenario: Lecturas distinguibles

- **WHEN** un cliente inspecciona las herramientas disponibles
- **THEN** las de sólo lectura están marcadas como tales

#### Scenario: Dar de alta o de baja no se puede por acá

- **WHEN** se busca crear una persona o darla de baja desde el servidor
- **THEN** no hay herramienta que lo haga, y la respuesta indica que eso se
  resuelve en la administración de la aplicación

## ADDED Requirements

### Requirement: El padrón se administra desde el asistente

El servidor MCP DEBE (MUST) permitir ver quiénes integran el padrón y cambiarles
el rol global y el squad.

Cambiar el rol o el squad DEBE (MUST) exigir el mismo permiso que exige la
aplicación, resuelto con las mismas reglas, y DEBE (MUST) quedar auditado a
nombre de quien lo hizo, con el valor anterior.

#### Scenario: Ver el padrón

- **WHEN** se pide la lista de personas
- **THEN** llega su correo, su nombre, su rol, su squad y si está activa
- **AND** no llegan identificadores internos ni credenciales

#### Scenario: Repartir los roles

- **WHEN** quien opera administra la aplicación y cambia el rol de una persona
- **THEN** el sistema lo aplica y lo registra con el rol anterior y el nuevo

#### Scenario: Quien no administra, no reparte

- **WHEN** quien opera no administra la aplicación e intenta cambiar un rol o un
  squad
- **THEN** el sistema lo rechaza

#### Scenario: Nadie se baja a sí mismo

- **WHEN** quien opera intenta cambiar su propio rol
- **THEN** el sistema lo rechaza, porque un descuido dejaría a la instancia sin
  quien la administre

#### Scenario: El squad tiene que existir y estar vigente

- **WHEN** se asigna a alguien un squad inexistente o dado de baja
- **THEN** el sistema lo rechaza y lo dice, en vez de dejar a la persona
  apuntando a un lugar del que no va a aparecer en ningún selector

#### Scenario: Quedarse sin squad es una respuesta

- **WHEN** se deja a alguien sin squad
- **THEN** el sistema lo acepta, y la respuesta advierte que sin squad esa persona
  deja de ver trabajo

#### Scenario: La persona no existe

- **WHEN** el correo indicado no corresponde a nadie
- **THEN** el sistema lo dice con ese correo en el mensaje, en vez de fallar de
  forma genérica
