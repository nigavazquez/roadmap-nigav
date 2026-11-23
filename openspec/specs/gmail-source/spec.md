# gmail-source Specification

## Purpose
Cómo el asistente usa el correo de una persona sin que Roadmap IT lo custodie: la
conexión personal y opcional a Gmail, la búsqueda acotada que el servidor impone
siempre, los borradores que la persona revisa y envía, y lo que pasa con el
permiso al desconectar o en la baja.
## Requirements
### Requirement: La conexión a Gmail es personal y opcional

El sistema DEBE (MUST) permitir que cada persona conecte su propia cuenta de
Gmail, y NO DEBE (MUST NOT) leer el correo de nadie que no la haya conectado.

La conexión DEBE (MUST) pedirse en un consentimiento aparte del ingreso a la
aplicación y aparte del de Chat: ni entrar a Roadmap IT ni conectar Chat conceden
acceso a Gmail.

#### Scenario: Persona que nunca conectó

- **WHEN** una persona usa Roadmap IT sin haber conectado Gmail
- **THEN** la aplicación y el servidor MCP funcionan igual que antes, y no se lee
  ningún correo suyo

#### Scenario: Conectar Chat no conecta Gmail

- **WHEN** una persona conecta Google Chat
- **THEN** el consentimiento no incluye permisos de Gmail y su correo sigue sin
  leerse

#### Scenario: Otra cuenta de Google

- **WHEN** en la pantalla de Google la persona elige una cuenta que no es la
  suya en Roadmap IT
- **THEN** la conexión no se guarda, el permiso se revoca y la persona ve que
  tiene que conectar su propia cuenta

#### Scenario: Instancia sin Gmail habilitado

- **WHEN** Gmail no está habilitado en la instancia
- **THEN** la sección aparece deshabilitada y no se ofrece conectar

### Requirement: Sólo leer y preparar borradores

El sistema DEBE (MUST) pedirle a Google únicamente el permiso de lectura de
correo y el de redactar borradores, y NO DEBE (MUST NOT) conservar una conexión
cuyo permiso concedido incluya cualquier otro.

El sistema NO DEBE (MUST NOT) contener operaciones que envíen correo, que
envíen un borrador, o que modifiquen, archiven, etiqueten o borren mensajes.

#### Scenario: Google concede lo pedido

- **WHEN** el permiso concedido contiene exactamente la lectura y la redacción
  de borradores
- **THEN** la conexión se guarda

#### Scenario: Google concede de más

- **WHEN** el permiso concedido incluye cualquier otro permiso
- **THEN** la conexión no se guarda, el permiso se revoca y la persona ve que se
  rechazó y por qué

### Requirement: La lectura es por búsqueda acotada

El sistema DEBE (MUST) leer correo sólo como respuesta a una búsqueda que lleve
una consulta no vacía, y DEBE (MUST) acotarla siempre a una ventana de como
máximo 90 días, excluyendo promociones, redes sociales, spam, papelera y chats,
sin que la consulta pueda ampliar esos límites.

#### Scenario: Búsqueda sin consulta

- **WHEN** se pide una búsqueda sin consulta
- **THEN** el sistema la rechaza sin leer nada

#### Scenario: Ventana más larga que la permitida

- **WHEN** se pide una ventana de más de 90 días
- **THEN** el sistema la rechaza indicando el máximo

#### Scenario: La consulta intenta ampliar los límites

- **WHEN** la consulta pide spam, papelera o promociones, o combina términos con
  OR
- **THEN** los límites del sistema se aplican igual sobre toda la consulta

#### Scenario: La consulta intenta salirse de su agrupación

- **WHEN** la consulta cierra un paréntesis que no abrió, deja un paréntesis o
  una comilla sin cerrar, o usa llaves
- **THEN** el sistema la rechaza sin leer nada

#### Scenario: Gmail devuelve algo fuera de los límites

- **WHEN** entre los resultados de Gmail aparece un mensaje fuera de la ventana
  o con una etiqueta excluida
- **THEN** el sistema no lo devuelve

### Requirement: Los borradores no se envían

El sistema DEBE (MUST) permitir crear un borrador nuevo y un borrador de
respuesta en el Gmail de quien conectó, y NO DEBE (MUST NOT) enviarlo: el envío
queda siempre en manos de la persona, desde Gmail.

Una respuesta DEBE (MUST) quedar en el mismo hilo que el mensaje respondido, y
sólo DEBE (MUST) poder prepararse sobre un mensaje que la búsqueda acotada puede
ver.

#### Scenario: Borrador nuevo

- **WHEN** se pide un borrador con destinatarios, asunto y cuerpo
- **THEN** queda en los borradores de la persona, sin enviar, y se devuelve un
  enlace a la carpeta de borradores

#### Scenario: Respuesta en borrador

- **WHEN** se pide responder a un mensaje reciente de la bandeja
- **THEN** el borrador queda en el hilo de ese mensaje, dirigido a quien lo
  escribió (o a todos, si se pide), con el asunto de la conversación

#### Scenario: Respuesta a un mensaje fuera de alcance

- **WHEN** se pide responder a un mensaje de más de 90 días, o que está en spam,
  papelera, promociones o redes sociales
- **THEN** el sistema lo rechaza sin crear nada

### Requirement: El correo no se guarda

El sistema NO DEBE (MUST NOT) persistir el contenido de los correos leídos ni el
cuerpo de los borradores. Lo único que DEBE (MUST) conservar es el permiso de
Google, cifrado y atado a la persona y a Gmail.

#### Scenario: Permiso en reposo

- **WHEN** se guarda la conexión de una persona
- **THEN** su permiso queda cifrado, nunca se muestra, y no se descifra si se lo
  copia a otra persona o a la conexión de Chat

### Requirement: La conexión a Gmail termina limpia

El sistema DEBE (MUST) borrar la conexión cuando la persona desconecta, y DEBE
(MUST) revocar el permiso ante Google al hacerlo. Cuando Google deja de aceptar
el permiso, DEBE (MUST) mostrar la conexión como caída y no intentar nada hasta
que se vuelva a conectar.

#### Scenario: Desconectar

- **WHEN** una persona desconecta Gmail
- **THEN** su conexión se borra y el permiso queda revocado en Google

#### Scenario: Google revoca el acceso

- **WHEN** Google rechaza el permiso guardado
- **THEN** la conexión se muestra como caída, con la acción de volver a conectar

