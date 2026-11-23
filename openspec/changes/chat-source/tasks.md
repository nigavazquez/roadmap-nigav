## 1. Datos y cifrado

- [x] 1.1 Agregar `GoogleChatConnection` (`userId` único, `encryptedRefreshToken`,
      `grantedScopes`, `connectedAt`, `lastUsedAt`, `revokedAt`) y
      `ChatSpaceSelection` (`userId`, `spaceName`, `displayName`, `spaceType`,
      `@@unique([userId, spaceName])`) a `prisma/schema.prisma`, con una
      migración que sólo agregue
- [x] 1.2 Agregar `@aws-sdk/client-kms` y `src/modules/google-chat/crypto.ts` con
      `encrypt`/`decrypt` sobre `ROADMAP_CHAT_KMS_KEY_ID` y contexto `{userId}`, y
      `isChatEnabled()` que es `false` sin la variable
- [x] 1.3 Sumar `ROADMAP_CHAT_KMS_KEY_ID` a `.env.production.example` y al runbook

## 2. Cliente de Google (sólo lectura)

- [x] 2.1 `src/modules/google-chat/client.ts`: `SCOPES` constante con los tres
      `readonly`, `refreshAccessToken`, `listSpaces()` (paginado, sin
      `DIRECT_MESSAGE`) y `listMessages(space, since, limit)` con tope de páginas.
      Sólo GET contra `chat.googleapis.com`
- [x] 2.2 `invalid_grant` al refrescar marca `revokedAt` y devuelve un error de
      dominio «reconnect needed»
- [x] 2.3 Test que falle si el archivo contiene `method: "POST"`, `PATCH` o
      `DELETE` hacia `chat.googleapis.com` (la garantía es por construcción)

## 3. Servicio

- [x] 3.1 `connect(userId, code)`: intercambia el code, **rechaza si
      `grantedScopes ⊄ SCOPES`** sin guardar nada, cifra y guarda; conserva la
      selección si ya existía (reconexión)
- [x] 3.2 `disconnect(userId)`: revoca en `oauth2.googleapis.com/revoke` y borra
      conexión y selección
- [x] 3.3 `setSpaces(userId, spaces)`: reemplaza la selección, sólo con espacios
      que `listSpaces()` devuelve para esa persona
- [x] 3.4 `readMessages(userId, space, {since, keys, limit})`: rechaza espacios
      no elegidos, filtra por `keys` sin distinguir mayúsculas, arma el `link`,
      actualiza `lastUsedAt` y no persiste texto
- [x] 3.5 `logActivity` en connect, disconnect y setSpaces (con los espacios que
      quedaron); ninguna entrada con texto de mensajes
- [x] 3.6 Tests: guarda de scopes, espacio no elegido, filtro por keys,
      reconexión conserva selección, disconnect borra todo

## 4. La conexión muere con la persona

- [x] 4.1 En el servicio, resolver la conexión sólo si su dueño está activo y sin
      `deletedAt`, en cada lectura: una fila que sobreviva no sirve para nada
- [x] 4.2 Trigger de Postgres en la migración: `AFTER UPDATE OF "isActive",
      "deletedAt" ON "User"`, cuando `isActive` pasa a `false` o `deletedAt` deja
      de ser nulo, borra la conexión y la selección de esa persona. Vale para todo
      camino (interfaz, MCP, script, SQL) sin tocar `src/modules/users/`
- [x] 4.3 Tests contra la base: la baja y el borrado del padrón dejan sin conexión
      ni selección; una persona inactiva con fila residual no puede leer

## 5. Consentimiento y pantalla

- [x] 5.1 `src/app/api/integrations/google-chat/connect/route.ts`: exige sesión,
      arma la URL con `access_type=offline`, `prompt=consent`, sin
      `include_granted_scopes`, y `state` firmado con `AUTH_SECRET`
      (persona + vencimiento de 10 min)
- [x] 5.2 `.../callback/route.ts`: valida `state` contra la sesión, llama a
      `connect` y vuelve a Settings con el resultado (ok, rechazado por scopes,
      error)
- [x] 5.3 `src/components/settings/google-chat.tsx` en `settings/page.tsx`:
      estados deshabilitado, sin conectar, conectado (espacios con casillas,
      Save, último uso, Disconnect) y caído (Reconnect). Todo en inglés

- [x] 5.4 Buscador de espacios y personas: los chats grupales, que Google no
      nombra, se nombran y se buscan por sus miembros (`listMemberNames`); lo
      filtrado se oculta sin desmontarse, para no perder lo tildado
- [x] 5.5 Settings con secciones colapsables (`CollapsibleCard` sobre
      `<details>`); Google Chat se abre sola al volver del consentimiento

## 6. MCP

- [x] 6.1 `list_chat_spaces` en `mcp/tools.ts` (`readOnly: true`): estado de la
      conexión y espacios elegidos; sin conexión responde cómo conectar, sin
      fallar
- [x] 6.2 `read_chat_messages {space, since?, keys?, limit?}` (`readOnly: true`):
      devuelve `_untrusted` y `messages[]` con fecha, autor, hilo y link;
      espacio no elegido → error accionable
- [x] 6.3 Tests de las dos tools con el cliente de Google simulado

## 7. Documentación

- [x] 7.1 `docs/google-chat.md`: por qué en Roadmap IT y no CLI local, por qué KMS,
      por qué sin DMs, y los pasos de alta en Google y AWS
- [x] 7.2 `docs/mcp.md`: las dos tools en la tabla

## 8. Verificación

- [ ] 8.1 `openspec validate --specs --strict`, `npm run typecheck`,
      `npm run lint` y la suite en verde
- [x] 8.2 Alta en Google y AWS según `docs/google-chat.md`
- [ ] 8.3 En producción con la cuenta de Pablo: conectar, comprobar en Google que
      los permisos son sólo los tres de lectura, elegir un espacio de prueba,
      `read_chat_messages keys=["RFQ"]` por MCP, desconectar y comprobar que la
      fila desaparece y el permiso quedó revocado
- [ ] 8.4 Comprobar que proyectos, tareas y credenciales MCP existentes quedan
      intactos después del deploy
