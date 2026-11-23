## Context

El servidor MCP tiene 27 herramientas y todas son sobre el trabajo. La spec lo
declara: *"el servidor MCP DEBE exponer lectura y edición del trabajo, y no
exponer operaciones de borrado"*. No hay nada que toque personas.

Eso alcanzaba mientras el permiso salía de cuatro lados y ninguno se administraba
de verdad. Con un solo eje, el rol es el dato, y repartirlo pasa a ser una
operación frecuente y consecuente.

La autorización ya está resuelta en un lugar que las dos superficies comparten:
`assertCan` en `src/lib/rbac/authorize.ts`. Y la escritura también:
`setUserRole` y `setUserSquad` en `src/modules/users/service.ts` validan, escriben
y auditan. Lo que falta es exponerlo, no volver a escribirlo.

## Goals / Non-Goals

**Goals:**

- Poder repartir roles y squads sin salir del asistente.
- Que la regla sea exactamente la de la aplicación, resuelta por el mismo código.
- Que cada cambio quede auditado a nombre de quien lo hizo.
- Que el error diga qué hacer cuando la persona no existe o el squad está de baja.

**Non-Goals:**

- Dar de alta o de baja personas. Ver abajo.
- Administrar squads —crearlos, cambiarles las tribus—. Es otra pantalla y otra
  decisión; si hace falta, es un cambio aparte.
- Tocar `ProjectMember`. La membresía ya no habilita nada, así que administrarla
  por MCP sería exponer un registro que no decide.

## Decisions

### El alta y la baja no entran

Son las dos operaciones que más parecen pertenecer acá y las dos que se dejan
afuera, por razones distintas.

El **alta** reserva un correo del dominio para siempre —`User.email` es único y no
se libera— y arrastra la decisión de a qué squad va la persona. Equivocarse cuesta
una fila que no se puede borrar sin partir un historial en dos.

La **baja** ahora mueve el trabajo de alguien: enumera lo que queda sin dueño y
pide resolverlo ítem por ítem. Eso es un diálogo, no un parámetro; una herramienta
que lo hiciera en una llamada tendría que decidir sola a quién pasarle catorce
cosas, que es exactamente lo que la pantalla existe para no hacer.

Las dos se quedan donde están. Esta superficie es para el dato que cambia seguido
y se corrige sin consecuencias.

### Sólo Administrador, y por el mismo camino que la aplicación

Las dos escrituras autorizan con `assertCan(actor, "user:manage")`. No se
comprueba el rol a mano: una herramienta que decidiera por su cuenta sería una
segunda política de acceso que se despega de la primera, que es la razón por la
que el resto de la superficie tampoco lo hace.

`user:manage` no está en ningún conjunto de roles, así que en los hechos lo puede
un Administrador. Si algún día un Technical Lead tuviera que repartir roles en su
tribu, se cambia el mapa de permisos y estas herramientas lo heredan sin tocarlas.

### El techo de alcance no aplica, y hay que decirlo

`assertCan` acota por tribu cuando el recurso vive en un squad. Una persona no
vive en un squad: **pertenece** a uno, y cambiarla de squad es justamente moverla
de tribu. Pasarle un `squadId` al techo haría que el administrador no pudiera
sacar a nadie de la tribu en la que está.

Como quien puede hacer esto es Administrador —que no tiene techo—, la diferencia
no cambia el resultado hoy. Queda anotada porque es la clase de asimetría que, si
mañana se abre el permiso a otro rol, hay que resolver antes.

### `list_people` no es una herramienta de administración

Es de lectura y no exige `user:manage`: ya se puede ver el padrón desde varias
lecturas —los responsables de las tareas, los integrantes de un proyecto— y
esconder la lista no protegería nada. Devuelve correo, nombre, rol, squad y si
está activa. Nada más: ni identificadores internos, ni fechas de alta, ni
credenciales.

### Por correo, no por identificador

Es la regla que la spec ya fija para toda la superficie, y acá importa el doble:
un identificador interno en una conversación es una cadena que nadie puede
verificar, y confundirse de persona al cambiar un rol es un error silencioso.

## Risks / Trade-offs

- **Cambiar un rol por MCP es más fácil que por pantalla, y eso corta para los dos
  lados** → Lo mitiga que sólo lo pueda un Administrador y que todo quede
  auditado con nombre y valor anterior. No lo mitiga del todo: es el precio de
  poder hacerlo conversando.

- **Un administrador puede bajarse a sí mismo** → La pantalla lo impide
  (`No podés cambiar tu propio rol`). Estas herramientas tienen que impedirlo
  igual, o el primer accidente deja la instancia sin quien la administre.

- **La superficie deja de ser sólo "el trabajo"** → Es un cambio real de lo que la
  spec promete y por eso se actualiza el requisito en vez de estirar su lectura.
  El límite nuevo es explícito: rol y squad sí, alta y baja no.
