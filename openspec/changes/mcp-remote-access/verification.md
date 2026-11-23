# Cobertura de los escenarios de la spec

Recorrido de los 15 escenarios de `specs/mcp-server/spec.md`, uno por uno.

## El servidor se alcanza sin copia local

| Escenario | Cómo se verifica |
|---|---|
| Cliente sin copia del proyecto | `mcp-route` · «con credencial válida el protocolo arranca» y «la identidad de la llamada sale de la credencial». La ruta se llama como lo haría un cliente: peticiones JSON-RPC con la credencial en la cabecera, sin nada del proyecto en juego |
| Modo local para desarrollo | `mcp-identity` · «sin contexto sigue funcionando el modo local por variable» |
| Sin credencial no hay superficie | `mcp-route` · «sin credencial responde 401 y no enumera la superficie», que comprueba que el cuerpo del rechazo no contiene ni un nombre de herramienta. Más «con una credencial que no existe, también 401» y «una credencial revocada deja de servir» |

## El volumen de un cliente automatizado está acotado

| Escenario | Cómo se verifica |
|---|---|
| Ráfaga de llamadas | `mcp-rate-limit` · «rechaza la que se pasa, diciendo cuándo reintentar» |
| El límite no depende del cliente | `mcp-rate-limit` · «el límite se sigue aplicando aunque el cliente ignore el rechazo» e «insistir no extiende el castigo» |

## Identidad declarada y verificada

| Escenario | Cómo se verifica |
|---|---|
| Persona inexistente o inactiva | `mcp-identity` · «los dos caminos rechazan a una persona inactiva». Y `mcp-credentials` · «una credencial deja de resolver si la persona queda inactiva», que es el mismo requisito por la otra puerta |
| Identidad no reclamada | `mcp-identity` · «los dos caminos rechazan una identidad que nadie reclamó» |
| Cambio de rol | Sale de resolver contra la base en cada llamada, que es lo que prueban los casos de inactiva y sin reclamar. **Sin prueba dedicada del cambio de rol en caliente**: pendiente |
| Cada quien escribe con su nombre | `mcp-identity` · «dos identidades a la vez no se pisan» |
| El rol de quien pide es el que manda | `mcp-identity` · «el rol de quien pide es el que manda: consulta no escribe» |

## Alcance de lectura explícito

| Escenario | Cómo se verifica |
|---|---|
| Sin squad asignado | Cubierto por el comportamiento de `inScope`, que devuelve verdadero sin squad. **Sin prueba dedicada**: pendiente |
| Consulta por identificador | `mcp-read-scope` · «get_project responde "no existe" para el de otro squad», el equivalente de tareas, y «el mensaje de fuera de alcance es idéntico al de inexistente» |
| Ninguna consulta queda fuera de la regla | `mcp-read-scope` · «ninguna lectura nueva con identificador entra sin revisar el alcance». **Es un alambre de tropiezo, no una demostración**: si alguien rompe el alcance de una lectura existente sin cambiar su firma, ese test no lo ve |

## Notificaciones por correo apagadas por defecto

| Escenario | Cómo se verifica |
|---|---|
| Alta masiva | El valor por omisión sigue siendo sin correo, probado en `mcp-identity` · «la preferencia de correo viaja con la llamada» |
| Varias personas a la vez | `mcp-identity` · «que una llamada habilite el correo no cambia a la de al lado» |

## Lo que queda sin cubrir

1. **Cambio de rol en caliente** y **sin squad asignado**: los dos salen del
   comportamiento probado por otros casos, pero no tienen prueba propia.
2. **Las tres audiencias con un cliente real** (tarea 8.4): las pruebas ejercitan
   la ruta desde el mismo proceso, no desde un cliente MCP de verdad. Falta
   conectar Claude Code contra la dirección remota con las tres credenciales.
3. **Tiempo de respuesta después de habilitarlo** (tarea 8.5): es el riesgo de
   compartir proceso con la aplicación, y sólo se puede mirar con uso real.
