## ADDED Requirements

### Requirement: La conexión a Chat es personal y opcional

El sistema DEBE (MUST) permitir que cada persona conecte su propia cuenta de
Google Chat, y NO DEBE (MUST NOT) leer Chat de nadie que no la haya conectado.

La conexión DEBE (MUST) pedirse en un consentimiento aparte del ingreso a la
aplicación: entrar a Roadmap IT no concede lectura de Chat.

#### Scenario: Persona que nunca conectó

- **WHEN** una persona usa Roadmap IT sin haber conectado Chat
- **THEN** la aplicación y el servidor MCP funcionan igual que antes, y no se lee
  ningún chat suyo

#### Scenario: Ingreso a la aplicación

- **WHEN** una persona ingresa a Roadmap IT con su cuenta de Google
- **THEN** el consentimiento que se le pide no incluye permisos de Chat

#### Scenario: Conexión

- **WHEN** una persona conecta Chat y acepta el consentimiento de Google
- **THEN** la conexión queda registrada a su nombre y ningún espacio queda
  elegido todavía

### Requirement: Sólo lectura por construcción

El sistema DEBE (MUST) pedirle a Google únicamente permisos de lectura de Chat, y
NO DEBE (MUST NOT) conservar una conexión cuyo permiso concedido incluya
cualquier otro.

El sistema NO DEBE (MUST NOT) contener operaciones que envíen, editen o borren
mensajes o espacios.

#### Scenario: Google concede sólo lectura

- **WHEN** el permiso que Google concede contiene sólo los permisos de lectura
  pedidos
- **THEN** la conexión se guarda

#### Scenario: Google concede de más

- **WHEN** el permiso que Google concede incluye algún permiso que no es de
  lectura
- **THEN** la conexión no se guarda y la persona ve que se rechazó y por qué

### Requirement: Se lee sólo lo que la persona eligió

El sistema DEBE (MUST) leer únicamente los espacios que la persona eligió, y NO
DEBE (MUST NOT) ofrecer mensajes directos para elegir.

#### Scenario: Elegir espacios

- **WHEN** una persona conectada abre la sección de Chat
- **THEN** ve los espacios y chats grupales de los que es miembro, puede marcar
  cuáles se leen, y los mensajes directos no aparecen en la lista

#### Scenario: Espacio no elegido

- **WHEN** se pide leer un espacio que la persona no eligió
- **THEN** el sistema lo rechaza sin leerlo

#### Scenario: Dejar de elegir un espacio

- **WHEN** una persona desmarca un espacio
- **THEN** a partir de ese momento ese espacio no se lee

### Requirement: Los mensajes no se guardan

El sistema NO DEBE (MUST NOT) persistir el contenido de los mensajes de Chat.
Lo único que DEBE (MUST) conservar es el permiso de Google, cifrado, y la lista
de espacios elegidos.

#### Scenario: Lectura

- **WHEN** se leen mensajes de un espacio elegido
- **THEN** se devuelven a quien los pidió y no queda copia de su texto en Roadmap IT

#### Scenario: Permiso en reposo

- **WHEN** se guarda la conexión de una persona
- **THEN** su permiso de Google queda cifrado y nunca se muestra, ni a ella ni a
  un administrador

### Requirement: La conexión termina limpia

El sistema DEBE (MUST) borrar la conexión y los espacios elegidos cuando la
persona desconecta, y DEBE (MUST) revocar el permiso ante Google al hacerlo.

Cuando Google deja de aceptar el permiso, el sistema DEBE (MUST) mostrar la
conexión como caída y pedir que se vuelva a conectar, sin leer nada mientras
tanto.

#### Scenario: Desconectar

- **WHEN** una persona desconecta Chat
- **THEN** su conexión y sus espacios elegidos se borran, y el permiso queda
  revocado en Google

#### Scenario: Google revoca el acceso

- **WHEN** Google rechaza el permiso guardado de una persona
- **THEN** la conexión se muestra como caída, con la acción de volver a conectar,
  y ninguna lectura se intenta hasta entonces

#### Scenario: Volver a conectar

- **WHEN** una persona con la conexión caída vuelve a conectar
- **THEN** conserva los espacios que tenía elegidos
