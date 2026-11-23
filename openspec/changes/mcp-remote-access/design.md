## Context

El servidor MCP se escribió para que **una** persona operara la aplicación desde
su máquina. Ese supuesto está en todas partes: el transporte arranca un proceso
local, la identidad se declara en una variable de entorno, y la decisión de mandar
o no correos se toma una vez al arrancar y vale para todo el proceso.

Nada de eso es un descuido: para un operador único es la solución correcta y la
más simple. Deja de serlo cuando la superficie se abre a tres audiencias con
permisos distintos.

Lo que ya está resuelto y conviene no volver a resolver:

- La librería que ya se usa trae un transporte HTTP en el formato de peticiones y
  respuestas estándar de la web, que es exactamente el que consume una ruta de la
  aplicación. No hace falta dependencia nueva ni un servicio aparte.
- La aplicación ya autentica contra el proveedor corporativo y restringe el
  dominio. Si el servidor vive dentro de la aplicación, sabe quién pregunta sin que
  nadie lo declare.
- Los tres perfiles pedidos —consulta, desarrollo y conducción— ya son los roles
  del sistema, con sus reglas escritas y probadas. No hay un modelo de permisos
  nuevo que diseñar.
- Las siete operaciones de escritura ya piden autorización antes de tocar nada.

## Goals / Non-Goals

**Goals:**

- Que usar el servidor no exija copia del código, instalación ni acceso a la base.
- Que cada cambio quede registrado a nombre de quien lo pidió.
- Que el permiso se evalúe con el rol de quien pide.
- Que ninguna consulta devuelva algo fuera del alcance de quien pregunta.
- No inventar un modelo de permisos: usar el que ya existe.

**Non-Goals:**

- El flujo de autorización que exige la aplicación web para conectores propios.
  Esta propuesta apunta a los clientes de escritorio y de línea de comandos.
- Ampliar la superficie. No se agregan herramientas ni se expone borrado.
- Un servicio separado. El servidor vive dentro de la aplicación.
- Cambiar el modo local, que se conserva tal cual para desarrollo.

## Decisions

### El servidor vive dentro de la aplicación, no al lado

Se monta como una ruta más. La alternativa era un proceso aparte detrás del mismo
proxy.

Se descarta porque duplicaría todo lo que la aplicación ya resuelve: conexión a la
base, sesión, roles, y el despliegue. Y porque **la identidad es justamente lo que
se quiere reutilizar**: un proceso aparte tendría que reimplementar la verificación
de sesión, que es la parte donde un error se paga caro.

El costo es que la superficie comparte proceso con la aplicación, así que una
llamada cara afecta a quien está navegando. Se mitiga con el límite de volumen, y
se vigila con la métrica de tiempo de respuesta.

### La identidad se resuelve por llamada, no por proceso

La función que hoy lee la variable de entorno pasa a recibir el contexto de la
petición. Cuando la llamada llega por red, la identidad sale de la sesión; cuando
el servidor se levanta localmente, sigue saliendo de la configuración.

Es deliberado que sean **dos caminos y no uno**: eliminar el modo local obligaría a
tener sesión para desarrollar, y hoy en las máquinas de desarrollo no hay
credenciales del proveedor de identidad.

Lo que no se conserva es que la variable tenga efecto sobre el acceso remoto. Si lo
tuviera, cualquiera podría declararse otra persona.

### El alcance de lectura pasa de informativo a obligatorio

Hoy la regla dice que el servidor informa a qué squad se limita. Con la superficie
alcanzable sólo por quien ya tenía el código y la base, alcanzaba. Al abrirla, cada
consulta sin alcance es una fuga.

Cuatro consultas devuelven contenido pidiendo un identificador y sin mirar el
alcance. Pasan a comportarse como las demás, y ante algo fuera de alcance responden
como si no existiera en vez de negar el acceso: decir "existe pero no podés verlo"
ya filtra información.

### Sobre el correo, la decisión se toma por llamada

Hoy se decide una vez al arrancar el proceso, borrando la clave del servicio de
correo del entorno. Con un proceso compartido eso significa que la elección de una
persona afectaría a todas, y además muta el entorno del proceso de la aplicación.

Pasa a viajar con la llamada. El valor por omisión no cambia: sin correo, salvo que
se pida.

### El límite de volumen se cuenta en el servidor

Un cliente automatizado genera mucho más tráfico que una persona, y la aplicación
corre en una máquina chica. El límite se cuenta por identidad y del lado del
servidor, no confiando en que el cliente se modere.

Se prefiere rechazar diciendo el motivo y cuándo reintentar, antes que degradar en
silencio: un asistente que recibe un error claro reintenta bien, y uno que recibe
lentitud reintenta peor.

### Autenticar primero lo que el equipo ya usa

Los clientes de escritorio y de línea de comandos pueden mandar una credencial en
la cabecera. La aplicación web exige un flujo de autorización completo con registro
dinámico, que es un cuerpo de trabajo aparte.

Se empieza por lo primero. Es lo que el equipo usa hoy, y deja el flujo completo
como una fase que suma sin rehacer.

## Risks / Trade-offs

- **La superficie pasa a ser alcanzable por red** → cada hueco de autorización se
  vuelve un problema real. Es el motivo de que el alcance de lectura pase a
  requisito y de que el rechazo sin credencial no revele qué herramientas existen.

- **Comparte proceso con la aplicación** → una llamada cara afecta a quien está
  navegando. Mitigado por el límite de volumen; conviene mirar el tiempo de
  respuesta después de habilitarlo.

- **Dos caminos de identidad** → el riesgo es que uno quede sin cubrir al cambiar
  algo. Se mitiga haciendo que los dos terminen en la misma verificación contra la
  base, y probando los dos.

- **Una credencial en cabecera es más débil que un flujo de autorización completo**
  → se asume a conciencia como primer paso, con la credencial acotada por persona y
  revocable. La alternativa era no habilitar nada hasta tener el flujo completo, que
  posterga el valor varios meses.

- **La aplicación web sigue sin poder conectarse** → es explícitamente el alcance
  siguiente, y conviene decirlo antes de que alguien lo prometa.

## Migration Plan

Sin cambios de esquema y sin infraestructura nueva.

El modo local sigue funcionando igual, así que quien lo use hoy no tiene que hacer
nada. Lo que cambia es que la variable de identidad no tiene efecto sobre el acceso
remoto.

Para volver atrás alcanza con dejar de exponer la ruta: el modo local queda intacto.

## Open Questions

- ~~Qué credencial~~ **Decidido: por persona.** Una credencial compartida
  reintroduce el problema que este cambio viene a resolver —que la auditoría no
  dice quién hizo qué— con otro nombre.

- ~~Dónde vive~~ **Decidido:** modelo nuevo que guarda sólo el hash, mostrada una
  sola vez al generarla, revocar es borrar la fila. El caso del usuario inactivo
  ya está cubierto: la verificación de identidad contra la base rechaza inactivos,
  así que dar de baja a alguien le corta el acceso sin revocar nada a mano.

- **Qué límite de volumen exacto.** Se arranca con uno holgado y configurable, y
  se ajusta con datos reales. Medir primero bloquearía el trabajo una semana para
  afinar un número que se puede cambiar sin migración.

- **El correo con identidades reales.** Hoy el valor por omisión asume cargas
  masivas de un operador. Con personas reales operando de a una, quizá corresponda
  otro valor por omisión, pero conviene decidirlo con uso real y no ahora.
