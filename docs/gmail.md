# Gmail como fuente

Product sigue sus proyectos con una corrida programada de Claude que lee correo
y Chat y actualiza Roadmap IT. Chat ya entraba por Roadmap IT (`google-chat.md`). El correo
no: sólo lo veía quien corría el plugin, con el conector de Gmail de claude.ai.
Además, la organización bloqueó el envío desde ese conector, así que la corrida
ya no podía preguntarles a los autores ni mandar el resumen.

Este cambio hace con Gmail lo mismo que con Chat, y suma borradores en lugar
de envíos. La spec es `gmail-source`; este documento cuenta el porqué.

## Cómo funciona, en una línea

Cada persona conecta su cuenta desde **Settings → Gmail**. El servidor MCP
suma cuatro tools:

- `gmail_status`: el estado de la conexión;
- `search_gmail`: la búsqueda acotada;
- `create_gmail_draft` y `create_gmail_reply_draft`: los borradores.

## Qué lee: búsqueda acotada

Se eligió esto por sobre «elegir etiquetas» como en los espacios de Chat,
porque la gente no etiqueta su correo y la selección quedaría vacía.

- **La consulta es obligatoria.** Sin consulta no se lee nada, así que el buzón
  nunca se baja entero.
- **La consulta no puede salirse de su paréntesis.** Se rechaza si cierra un
  paréntesis que no abrió, si deja uno o una comilla sin cerrar, o si usa
  llaves. Lo que Gmail hace con una consulta mal formada no está documentado,
  así que no se le manda.
- **Los límites los pone el servidor, siempre.** La consulta va entre
  paréntesis y afuera se agrega
  `newer_than:<días>d -in:spam -in:trash -in:chats -category:promotions -category:social`.
  Como Gmail une los términos con AND, la consulta sólo puede achicar el
  resultado: un `OR in:spam` queda adentro del paréntesis y no amplía nada.
- **Cada resultado se vuelve a filtrar** por etiquetas y fecha. Si Gmail
  devolviera algo fuera de los límites, Roadmap IT no lo pasa: la garantía no depende
  de cómo Gmail interprete la consulta.
- **La ventana** va de 1 a 90 días, con 14 por defecto (la misma que usan
  `/drift` y Chat).
- **El volumen** es de hasta 50 mensajes por búsqueda, con el cuerpo recortado
  a 4.000 caracteres.

**Por qué 90 días.** Arrancó en 30, y quedaba más corto que Chat (90) sin
motivo. Los proyectos NPI duran meses, y el hilo con un proveedor puede haber
empezado bien atrás. Se igualó a Chat. Lo que acota el riesgo no es tanto la
ventana como la consulta obligatoria, las exclusiones y el refiltrado.

## Qué escribe: borradores, nunca envíos

Roadmap IT deja un borrador en el Gmail de la persona: uno nuevo, o una respuesta en
el hilo del mensaje. La persona lo revisa y lo manda desde Gmail.

`gmail.compose` es el scope más chico que permite crear borradores, y también
permite enviar: Google no ofrece uno sólo para borradores. Por eso la garantía
es de construcción, como la de sólo lectura en Chat:

- `src/modules/gmail/client.ts` es el único archivo que habla con Gmail;
- sólo hace GET de mensajes y POST a `drafts`;
- un test lee el archivo y falla si aparece cualquier ruta para enviar,
  modificar, archivar o borrar.

Las respuestas sólo se preparan sobre mensajes que la búsqueda acotada puede
ver: si no, responder sería una puerta trasera para leer un mensaje de spam o
de hace un año.

Lo que viene del mensaje respondido lo escribió un tercero, así que se copia
con cuidado. De `From`, `Reply-To`, `To` y `Cc` sólo se toma la dirección de
cada entrada, nunca el nombre visible: `"jefe@example.com" <x@evil.com>` va
sólo a `x@evil.com`. De `Message-ID` y `References` sólo quedan los
identificadores `<…>`, para que no puedan arrastrar otro encabezado.

## Qué se guarda y qué no

| Se guarda | No se guarda |
|---|---|
| El permiso de Google, cifrado con KMS, con `{userId, source: "gmail"}` como contexto de cifrado | Ningún correo: se leen y se devuelven |
| Los scopes concedidos | El asunto y el cuerpo de los borradores |
| En la auditoría: conectar, desconectar y cada borrador con sus destinatarios | El token de acceso, que vive en memoria durante el request |

El contexto de cifrado incluye `source: "gmail"` para que un permiso de Gmail
copiado a la fila de Chat (o a la de otra persona) no se descifre. Chat sigue
cifrando con `{userId}`, así que no hubo que tocar sus permisos guardados.

## La cuenta tiene que ser la de la persona

El consentimiento le sugiere a Google la cuenta de Roadmap IT (`login_hint`), pero en
la pantalla de Google se puede elegir otra: una personal, o la de otra persona
con la sesión abierta en el mismo navegador. Al volver, Roadmap IT lee el perfil de
la cuenta conectada (`users/me/profile`, que alcanza con la lectura y no pide
permisos nuevos). Si no es la de la persona, revoca y no guarda nada.

Chat no hace esta comprobación: sólo sugiere la cuenta. Sumarla allá pide otro
camino, porque los scopes de Chat no permiten leer el perfil y su guarda
rechaza cualquier scope extra.

## Por qué una conexión aparte de la de Chat

- Quien quiere Chat no tiene por qué darle a Roadmap IT su correo, y al revés.
- Ampliar los scopes de la conexión de Chat obligaba a todos a reconectar, y
  ponía en un mismo token el permiso más sensible con el menos sensible.
- Si llega una tercera fuente (Drive), es el momento de unificar en una sola
  tabla.

## La conexión muere con la persona

Funciona igual que en Chat, con un trigger propio
(`gmail_source_drop_on_user_exit`) y la segunda capa en cada uso. Ver
`google-chat.md`.

## Alta, una vez

Se puede desplegar antes de hacer esto: sin `ROADMAP_GMAIL_ENABLED=true`, la
sección aparece como *not enabled*.

### Google (en el proyecto de GCP del cliente OAuth del login)

1. **APIs & Services → Library:** habilitar **Gmail API**.
2. **OAuth consent screen:** sumar estos dos scopes a los de Chat:
   - `https://www.googleapis.com/auth/gmail.readonly`
   - `https://www.googleapis.com/auth/gmail.compose`
3. **Credentials → el cliente del login (`AUTH_GOOGLE_ID`) → Authorized
   redirect URIs:** sumar
   `https://roadmap.example.com/api/integrations/gmail/callback`.
4. El cliente ya está marcado como **Trusted** por Chat; no hace falta repetirlo.

### Instancia

La llave KMS es la de Chat (`ROADMAP_CHAT_KMS_KEY_ID`). En `/opt/roadmap-it/.env`
hay que sumar:

```
ROADMAP_GMAIL_ENABLED=true
```

Después, reiniciar el contenedor de la app.

## Cómo lo configura cada persona

1. Roadmap IT → **Settings → Gmail → Connect Gmail**.
2. Google pide leer el correo y gestionar borradores → **Allow** en los dos.
   Si se destilda uno, Roadmap IT no guarda la conexión y lo explica.
3. Para comprobarlo, preguntale a Claude *«¿está conectado mi Gmail en Roadmap IT?»*.

Para desconectar, el mismo botón en Settings borra todo en Roadmap IT y revoca el
permiso. También se puede revocar desde *myaccount.google.com → Security →
Third-party access*; en ese caso Roadmap IT muestra **Reconnect**.

> **A comprobar en el alta:** Chat y Gmail comparten el cliente OAuth del login.
> Hay que verificar una vez, con una cuenta de prueba, que desconectar Gmail no
> deja caída la conexión de Chat (y al revés). Si pasara, la revocación tiene
> que dejar de llamar a `/revoke` y limitarse a borrar la copia en Roadmap IT.
