## Context

- **El problema.** La tribu Product conversa por Google Chat, sobre todo con
  China. Roadmap IT no tiene cómo leerlo, y `/drift` (plugin `product-drift`, repo
  `product-ai`) declara esa ceguera en cada informe.
- **Lo que ya existe.** Plataforma tiene un lector de sólo lectura,
  `platform-ai/tools/chat_read.py`:
  - pide tres scopes `readonly`;
  - sólo hace GETs;
  - después del consentimiento rechaza un token que haya recibido scopes de
    escritura;
  - marca la salida con `_untrusted`.

  Pero corre local: cada persona necesita un entorno de Python, el client
  secret y un archivo con su token.
- **Lo que tiene Roadmap IT hoy:**
  - un servidor MCP remoto en `src/app/api/mcp/route.ts`, con credenciales por
    persona (`src/modules/mcp-credentials/`) y la identidad por request en
    `mcp/identity.ts`;
  - login con Google por Auth.js, sólo con los scopes por defecto y sin
    refresh token;
  - corre en un EC2 con rol de instancia, con los secretos en un `.env` escrito
    a mano;
  - ningún código de cifrado.

## Goals / Non-Goals

**Goals:**

- Que una persona conecte Chat y elija espacios desde Roadmap IT, sin instalar nada.
- Que el asistente lea esos espacios por el MCP que ya tiene configurado.
- Mantener las garantías de `chat_read.py`: sólo lectura, guarda de scopes y
  texto marcado como no confiable.
- No guardar mensajes. Cifrar el permiso sin agregar una clave fija nueva.

**Non-Goals:**

- Mensajes directos.
- Escribir en Chat.
- Búsqueda global de Chat: la API no la tiene.
- Lectura desatendida o programada: eso es un agente y va a `registry/`, no
  acá.
- Índice o caché de mensajes.
- Cambios en `/drift`: van en `product-ai`, en un PR propio.

## Decisions

### El conector vive dentro de Roadmap IT, no como CLI local ni como servicio aparte

- **Por qué Roadmap IT:**
  - el usuario ya tiene el MCP de Roadmap IT configurado;
  - Roadmap IT ya tiene dominio, TLS, cliente OAuth de Google e identidad por
    persona.
- **Alternativas descartadas:**
  - **CLI local (`chat_read.py` empaquetado):** reparte el client secret y
    obliga a instalar Python en cada máquina.
  - **MCP remoto propio con OAuth de MCP:** es infraestructura nueva para
    mantener, cuando no hay ambiente de stage y Fargate sólo se justifica si el
    negocio adopta.
- **El costo:** Roadmap IT pasa a custodiar un permiso de Google por persona. Se
  mitiga cifrando con KMS y guardando sólo scopes de lectura.

### Consentimiento aparte del login, con el mismo cliente OAuth

- **Qué:** rutas propias `/api/integrations/google-chat/{connect,callback}` con
  `access_type=offline` y `prompt=consent`, sin `include_granted_scopes`.
- **Por qué no sumarlo al login:** obligaría a todos a aceptar leer Chat.
- **Por qué sin `include_granted_scopes`:** sin ese parámetro, Google no mezcla
  permisos concedidos antes en el token nuevo, que es lo mismo que evita
  `chat_read.py`.
- **Por qué el mismo cliente:** es el mismo proyecto de GCP y la misma pantalla
  de consentimiento, y sólo hay que sumarle un redirect.
- **CSRF:** el parámetro `state` se firma con `AUTH_SECRET` y lleva el id de la
  persona y un vencimiento de 10 minutos. El callback exige que coincida con la
  sesión.

### El permiso se cifra con KMS usando el rol de la instancia

- **Qué:** `Encrypt`/`Decrypt` directo sobre el refresh token, que ocupa bastante
  menos que los 4 KB de límite de KMS, con una llave `alias/roadmap-chat-tokens`.
- **Alternativa descartada:** una clave AES en el `.env`. Es otra credencial
  fija, contra la regla de no tener ninguna, y quien lee el `.env` descifra
  todo.
- **Contexto de cifrado:** `{userId}`. Así un permiso cifrado copiado a otra
  fila no se descifra.
- **En desarrollo:** sin `ROADMAP_CHAT_KMS_KEY_ID` la integración aparece
  deshabilitada en la pantalla. No hay un modo de desarrollo que guarde el
  permiso en claro.

### Un solo módulo habla con Google, y sólo con GET

- **Qué:** `src/modules/google-chat/client.ts` expone `listSpaces()` y
  `listMessages()`. Revocar el permiso va contra `oauth2.googleapis.com/revoke`,
  no contra Chat.
- **Sin SDK de Google:** con `fetch` alcanzan tres llamadas, y así el
  archivo queda chico de auditar.
- **El access token** vive en memoria durante el request. Si Google responde
  `invalid_grant`, la conexión se marca como caída (`revokedAt`).

### El filtro por palabras clave corre en el servidor

- **Por qué:** Chat no tiene búsqueda. `read_chat_messages` recorre el espacio
  por tiempo (`createTime >`), con un tope de páginas, y filtra por `keys` antes
  de responder.
- **Por qué importa:** sin filtro, una ventana de 14 días en un espacio activo
  son cientos de mensajes que irían enteros al contexto del asistente.

### Espacios elegidos: se guarda el nombre, la lista se pide en vivo

- **Qué se guarda:** `ChatSpaceSelection` guarda `spaceName` y un
  `displayName` para mostrar.
- **La lista para elegir** se le pide a Google cada vez que se abre la pantalla,
  filtrando `SPACE` y `GROUP_CHAT` y dejando afuera `DIRECT_MESSAGE`.
- **Al reconectar** se conserva la selección: la conexión caída no borra
  espacios; desconectar a propósito, sí.

### La conexión muere con la persona, en la base y en cada lectura

- **El problema:** `onDelete: Cascade` no corre en esta app. La baja marca
  `isActive=false` y el borrado del padrón marca `deletedAt`, los dos con
  `update`, y la extensión de borrado lógico de `src/lib/prisma.ts` sólo actúa
  en `delete`. Llamar a `disconnect` desde cada camino depende de que nadie se
  olvide.
- **Primera capa:** en cada lectura, el servicio sólo usa una conexión cuyo
  dueño está activo y sin `deletedAt`.
- **Segunda capa:** un trigger de Postgres sobre `User` borra de verdad la
  conexión y la selección cuando la persona pasa a inactiva o eliminada. Es el
  primer trigger del esquema y se justifica: es la única pieza que ve todos los
  caminos, incluidos un SQL a mano o un script de importación.
- **Lo que no hace:** el trigger no revoca el permiso ante Google. No hace
  falta, porque Roadmap IT borra la única copia, y suspender la cuenta de Workspace ya
  revoca los permisos de terceros. La revocación explícita queda para
  «Disconnect».
- **Alternativa descartada:** sumar los modelos a `CASCADE_ON_SOFT_DELETE`. Esa
  tabla sólo cubre hijos con borrado lógico, y la baja por `isActive` no pasa
  por ahí.

## Risks / Trade-offs

- **[Roadmap IT custodia permisos de lectura de chats de terceros]** → Scopes sólo de
  lectura con guarda post-consentimiento, cifrado KMS con contexto por persona,
  sin mensajes persistidos, borrado al desconectar o en la baja, y conectar,
  desconectar y cambiar espacios auditados.
- **[El `t3.micro` suma latencia por cada lectura de Chat]** → Tope de páginas
  por lectura; el rate limit del MCP (`mcp/rate-limit.ts`) ya aplica.
- **[Google exige la app de Chat configurada y marcada como Trusted]** → Pasos
  explícitos en la migración. Sin Trusted, los usuarios ven «app no
  verificada».
- **[Inyección por texto de terceros]** → `_untrusted` en la respuesta; los
  skills lo tratan como dato, con un eval en `product-drift`.
- **[KMS no disponible]** → La lectura falla con un error accionable. Lo
  cargado en Roadmap IT no depende de KMS.

## Migration Plan

1. **Infraestructura (Terraform):**
   - llave KMS y política para el rol de la instancia;
   - la variable `ROADMAP_CHAT_KMS_KEY_ID` en el `.env` de la instancia.
2. **Google (a mano, Pablo):**
   - habilitar la Chat API y configurar la app de Chat;
   - los tres scopes en la pantalla de consentimiento;
   - el redirect `https://roadmap.example.com/api/integrations/google-chat/callback`;
   - marcar el cliente como Trusted en API controls.
3. **Deploy:** con la migración aditiva de Prisma. Sin la variable de KMS, la
   sección aparece deshabilitada, así que desplegar antes que el paso 1 no
   rompe nada.
4. **Rollback:** revertir el deploy. Las tablas nuevas quedan huérfanas y no
   afectan a nada.

## Open Questions

- ¿Hace falta un tope de espacios elegidos por persona? En principio no: el
  costo está en cada lectura, no en la lista.
