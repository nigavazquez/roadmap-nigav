## Why

Para usar el servidor MCP hoy hace falta clonar el repositorio, instalar las
dependencias y tener conexión directa a Postgres. Pedirle eso a alguien para que
pueda consultar el estado de unas tareas es desproporcionado, y contra la base de
producción directamente no funciona: vive en un contenedor sin puerto publicado.

Y hay algo peor que el acceso: **la identidad es una sola**. Se declara en una
variable de entorno, así que un proceso equivale a una persona. Toda escritura
queda auditada a nombre de esa única persona y los permisos se evalúan con su rol,
no con el de quien realmente pide. Mientras el servidor lo operaba una sola
persona eso era aceptable; para que lo usen managers, desarrolladores y
stakeholders, deja de serlo.

## What Changes

- El servidor MCP se expone como una ruta de la propia aplicación. Quien lo use no
  necesita el repositorio, ni instalar nada, ni alcanzar la base: le habla al mismo
  dominio que ya usa para entrar por el navegador.
- **La identidad pasa a resolverse por llamada, desde la sesión autenticada.** Es
  el cambio de fondo: la auditoría y la autorización pasan a decir la verdad sobre
  quién hizo qué. La variable de entorno queda sólo para el modo local de
  desarrollo, que se conserva.
- **Los tres roles que hacen falta ya existen y no se tocan.** Quien tiene el rol
  de consulta sólo lee; quien es miembro escribe según su rol en cada proyecto;
  quien administra o conduce un squad tiene el alcance mayor. Las siete
  operaciones de escritura ya piden autorización, así que un usuario de consulta
  que intente escribir ya recibe el rechazo correspondiente.
- **Cuatro consultas dejan de devolver datos fuera del alcance de quien pregunta.**
  Hoy el detalle de un proyecto, el de una tarea, el catálogo de Key Results y el
  listado de la wishlist no se limitan por squad: con la superficie abierta a más
  gente eso deja de ser aceptable.
- Se revisa la regla de correos apagados por defecto. Hoy asume un operador único
  haciendo cargas masivas, y con identidades reales el criterio cambia.
- **BREAKING (operativo):** la variable que declaraba la identidad deja de tener
  efecto sobre el acceso remoto. Quien tenga una configuración basada en ella
  seguirá funcionando en local, pero contra el servidor remoto la identidad la
  determina la sesión.

Fuera de alcance, explícito: el flujo de autorización que exige la aplicación web
para conectores propios. Esta propuesta habilita los clientes de escritorio y de
línea de comandos, que son los que el equipo ya usa; el resto queda para una fase
siguiente.

## Capabilities

### New Capabilities

Ninguna. La superficie sigue siendo la misma capacidad; cambian sus reglas de
identidad y de alcance.

### Modified Capabilities

- `mcp-server`: la identidad deja de declararse por configuración y pasa a
  verificarse por llamada contra la sesión de quien pide, con la autorización
  evaluada con su rol. El alcance de lectura deja de ser informativo y pasa a ser
  obligatorio en toda consulta. Se suma cómo se alcanza el servidor y qué se exige
  para hacerlo.

## Impact

- **Código:** una ruta nueva en la aplicación que monta el servidor sobre el
  transporte HTTP que la librería ya trae; la resolución de identidad pasa a
  depender de la sesión; cuatro consultas incorporan el alcance por squad.
- **Dependencias:** ninguna nueva. El transporte necesario ya viene con la
  librería instalada.
- **Infraestructura:** ninguna. Misma máquina, mismo contenedor, mismo proxy,
  mismo dominio y mismo certificado.
- **Base de datos:** sin cambios de esquema.
- **Riesgo principal:** hasta ahora la superficie sólo era alcanzable por quien ya
  tenía el repositorio y la base; pasa a ser alcanzable por red. Eso convierte cada
  hueco de autorización en un problema real, y es el motivo de que el alcance de
  lectura pase de recomendación a requisito.
- **Riesgo secundario:** la aplicación corre en una máquina chica. Un cliente
  automatizado puede generar mucho más tráfico que una persona.
