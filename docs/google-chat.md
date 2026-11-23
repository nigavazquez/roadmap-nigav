# Google Chat como fuente

La tribu Product se entera de los atrasos por Google Chat antes que por
cualquier otro lado: ahí escriben la fábrica, la certificadora y el equipo de
China. Hasta este cambio, `/drift` miraba sólo el correo y cerraba cada informe
diciendo que no había podido ver Chat. La spec es `chat-source`; este documento
es el porqué.

## Cómo funciona, en una línea

Cada persona conecta su cuenta desde **Settings → Google Chat** y tilda los
espacios que Roadmap IT puede leer. El servidor MCP suma dos tools de sólo lectura:
`list_chat_spaces` y `read_chat_messages`.

## Por qué dentro de Roadmap IT

Plataforma ya tenía un lector: `platform-ai/tools/chat_read.py`. Es un CLI local
y funciona bien, pero para usarlo cada persona tiene que:

- armar un entorno de Python;
- recibir el *client secret* del cliente OAuth;
- guardar su permiso en un archivo de su máquina.

Para una tribu cuyo requisito es cero fricción, y con la regla de no repartir
credenciales fijas, eso no escala.

Roadmap IT ya tiene casi todo resuelto:

- dominio y TLS;
- el cliente OAuth de Google del login;
- identidad por persona;
- un MCP que la tribu ya tiene configurado.

Lo que suma es la custodia del permiso, y eso se resuelve con KMS.

Descartado también un MCP propio con OAuth de MCP: es infraestructura nueva para
mantener, en una instalación sin ambiente de stage.

De `chat_read.py` se heredan las garantías, no el código:

- los mismos tres scopes de lectura;
- la guarda que rechaza un permiso con cualquier otro scope;
- sólo GETs contra Chat;
- el aviso `_untrusted` en la salida.

## Qué se guarda y qué no

| Se guarda | No se guarda |
|---|---|
| El permiso de Google, cifrado con KMS y con el id de la persona como contexto de cifrado | Ningún mensaje: se leen, se filtran y se devuelven |
| Los scopes que Google concedió | El token de acceso, que vive en memoria durante el request |
| Los espacios elegidos (nombre y tipo) | El texto de los mensajes en la auditoría |

## Por qué KMS y no una clave en el `.env`

Una clave de cifrado en el `.env` sería una credencial fija más, y quien leyera
ese archivo descifraría todos los permisos. Con KMS la llave no sale de AWS, la
aplicación usa el rol de la instancia y cada operación queda en CloudTrail.

El contexto de cifrado `{userId}` impide que un permiso copiado a la fila de
otra persona se descifre.

## Por qué sin mensajes directos

Un DM no es trabajo del proyecto, y la elección tiene que ser explícita. Si
algún día hace falta, es una elección más en la lista, no un cambio de diseño.

## La conexión muere con la persona

La baja de una persona es un `UPDATE` (`isActive = false`), y sacarla del padrón
también (`deletedAt`). La cascada de la base sólo corre en un `DELETE`, y la
extensión de borrado lógico de `src/lib/prisma.ts` sólo actúa en `delete`.

Por eso son dos capas:

1. **Un trigger de Postgres sobre `User`**
   (`chat_source_drop_on_user_exit`). Borra la conexión y los espacios apenas la
   persona queda inactiva o eliminada, por cualquier camino: la interfaz, el
   MCP, un script o un SQL a mano. Es el primer trigger del esquema y se
   justifica justamente por eso.
2. **En cada lectura**, el servicio sólo usa una conexión cuyo dueño está activo
   y sin `deletedAt`.

El trigger no revoca el permiso ante Google, porque desde la base no se puede.
No hace falta: se borra la única copia, y suspender la cuenta de Workspace ya
revoca los permisos de terceros. **Disconnect** sí revoca explícitamente.

## Alta, una vez

Se puede desplegar antes de hacer esto: sin `ROADMAP_CHAT_KMS_KEY_ID`, la sección
aparece como *not enabled* y no rompe nada.

### Google (en el proyecto de GCP del cliente OAuth del login)

1. **APIs & Services → Library:** habilitar **Google Chat API**.
2. **Google Chat API → Configuration:** configurar la app.
   - Nombre: *Roadmap IT*.
   - Avatar: `avatar.png`.
   - Descripción: *Read-only project follow-up*.
   - Visibilidad: el dominio.

   La API lo exige aunque la app no postee nada.
3. **OAuth consent screen:** User type **Internal**. Agregar exactamente estos
   tres scopes:
   - `https://www.googleapis.com/auth/chat.spaces.readonly`
   - `https://www.googleapis.com/auth/chat.messages.readonly`
   - `https://www.googleapis.com/auth/chat.memberships.readonly`
4. **Credentials → el cliente del login (`AUTH_GOOGLE_ID`) → Authorized
   redirect URIs:** agregar
   `https://roadmap.example.com/api/integrations/google-chat/callback`.
5. **Admin console → Security → Access and data control → API controls → Manage
   third-party app access:** marcar el cliente de Roadmap IT como **Trusted**. Sin
   esto, las personas ven «app no verificada» o el acceso queda bloqueado.

### AWS

1. `terraform apply` en `infra/terraform`. Crea la llave
   (`alias/roadmap-chat-tokens`) y el permiso `kms:Encrypt`/`kms:Decrypt` para el
   rol de la instancia. El contenedor llega al rol porque el salto de metadata
   está en 2.
2. En `/opt/roadmap-it/.env`, agregar:
   ```
   ROADMAP_CHAT_KMS_KEY_ID=alias/roadmap-chat-tokens
   AWS_REGION=us-east-1
   ```
3. Reiniciar el contenedor de la app.

## Cómo lo configura cada persona

1. Roadmap IT → **Settings → Google Chat → Connect Google Chat**.
2. Google pide tres permisos de **sólo lectura** → **Allow**.
3. Tildar los espacios que tienen que ver con proyectos → **Save**.
4. Listo. Para comprobarlo, preguntale a Claude *«¿qué espacios de Chat ves en
   Roadmap IT?»*.

Para desconectar, el mismo botón en Settings borra todo en Roadmap IT y revoca el
permiso. También se puede revocar desde *myaccount.google.com → Security →
Third-party access*; en ese caso Roadmap IT muestra **Reconnect**.
