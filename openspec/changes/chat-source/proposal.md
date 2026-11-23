## Why

La tribu Product se entera de los atrasos por Google Chat antes que por
cualquier otro lado: ahí escriben la fábrica, la certificadora y el equipo de
China. Roadmap IT no puede leer Chat, así que el asistente que cruza el plan contra el
mundo (`/drift`) mira sólo el correo y cierra cada informe diciendo que no pudo
ver la conversación donde pasa lo importante. En la presentación de Roadmap IT a la
tribu (2026-09-25) quedó como el requerimiento de mayor prioridad, con una
condición: **cada persona elige qué chats se leen**.

Plataforma ya resolvió la lectura con un CLI local (`platform-ai/tools/chat_read.py`),
pero para usarlo cada persona tiene que armar un entorno de Python y recibir el
secreto del cliente OAuth. Eso choca con el requisito de cero fricción de la
tribu y con la regla de no repartir credenciales fijas.

## What Changes

- Cada persona puede **conectar su cuenta de Google Chat a Roadmap IT** desde
  Settings, con un consentimiento aparte del login y sólo con permisos de
  lectura. Quien no la conecta sigue exactamente como hoy.
- La persona **elige los espacios** que Roadmap IT puede leer. Los mensajes directos
  no se ofrecen. Lo no elegido no se lee.
- Roadmap IT **lee en el momento y no guarda mensajes**: lo único que persiste es el
  permiso de Google, cifrado, y la lista de espacios elegidos.
- La conexión **se puede cortar** desde Settings, se corta sola con la baja de
  la persona, y queda caída si Google revoca el acceso. En los tres casos Roadmap IT
  borra lo que guardaba.
- El servidor MCP suma **dos herramientas de sólo lectura**: ver los espacios
  elegidos y el estado de la conexión, y leer los mensajes recientes de un
  espacio elegido, filtrados por palabras clave. El texto sale marcado como
  contenido de terceros.
- Conectar, desconectar y cambiar los espacios queda **auditado**.

No hay cambios que rompan nada: todo es opcional y aditivo.

## Capabilities

### New Capabilities

- `chat-source`: la conexión personal a Google Chat, la elección de espacios,
  la garantía de sólo lectura, qué se guarda y qué no, y cómo termina la
  conexión.

### Modified Capabilities

- `mcp-server`: dos herramientas nuevas de lectura sobre Chat, acotadas a los
  espacios que eligió quien llama, con el texto marcado como no confiable.
- `access-and-audit`: la baja de una persona borra su conexión a Chat, y
  conectar, desconectar y cambiar espacios dejan rastro en la auditoría.

## Impact

- **Datos:** dos tablas nuevas, una para la conexión y otra para los espacios
  elegidos. La migración sólo agrega; no toca nada de lo cargado.
- **Aplicación:** una sección nueva en Settings y dos rutas para el
  consentimiento de Google.
- **MCP:** dos herramientas en `mcp/tools.ts`. La pantalla de administración
  del MCP las lista sola.
- **Infraestructura:**
  - una llave KMS para cifrar los permisos, con acceso desde el rol de la
    instancia;
  - Google Chat API habilitada;
  - la app de Chat configurada;
  - los tres scopes de lectura en la pantalla de consentimiento;
  - el redirect nuevo en el cliente OAuth existente.
- **Dependencias:** `@aws-sdk/client-kms`.
- **Fuera de Roadmap IT:** `product-ai` actualiza `/drift` para usar Chat como una
  fuente más. Va en su propio PR, en ese repo.
