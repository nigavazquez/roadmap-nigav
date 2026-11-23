## Context

El borrado lógico se implementa con una extensión del cliente: borrar se
convierte en marcar, y las lecturas reciben un filtro que excluye lo marcado.
Nadie miró qué pasaba con las relaciones en cascada.

La base declara once relaciones `onDelete: Cascade` entre modelos que tienen
borrado lógico. Postgres las ejecuta al borrar la fila; como la fila nunca se
borra, no se ejecuta ninguna. El resultado es un huérfano visible: el padre
desaparece de todas las pantallas y los hijos siguen apareciendo en las suyas.

Se verificó ejecutando, contra las funciones que usan las pantallas y no contra
la columna: tras borrar un proyecto, sus tareas seguían en el tablero y sus
cuarenta horas seguían en el resumen de backlog del squad.

## Goals / Non-Goals

**Goals**

- Que borrar un registro haga desaparecer lo que colgaba de él, en todas las
  vistas.
- Que la regla no dependa de acordarse en cada servicio.
- Que restaurar siga siendo posible, y que restaurar un padre no devuelva cosas
  que alguien había borrado por su cuenta.

**Non-Goals**

- Construir la restauración. Hoy no existe ninguna; este cambio se limita a no
  hacerla imposible.
- Cambiar qué se puede borrar o quién puede hacerlo.
- Convertir en cascada relaciones que la base declara `SetNull`.

## Decisions

### La cascada va en la extensión, no en los servicios

Las dos alternativas eran arreglar `deleteProject` y `deleteRoadmap`, o poner la
regla donde ya vive la conversión de borrar en marcar.

Se eligió la extensión porque el bug no es de esos dos servicios: es de la
decisión de emular el borrado. Cualquier camino que llame a `delete` —una acción
de la interfaz, una herramienta del MCP, un script de mantenimiento— tenía el
mismo agujero, y arreglar dos servicios deja abiertos los demás y los que se
escriban después.

La tabla de cascadas está copiada del esquema y se dice en el comentario, para
que quien agregue una relación sepa que tiene dos lugares que tocar. No se deriva
del esquema en tiempo de ejecución: Prisma no expone `onDelete` en su API
pública, y adivinarlo por convención de nombres es peor que una lista explícita
que se lee de un vistazo.

### Sólo se arrastra lo que está vivo

La cascada filtra por `deletedAt: null` antes de marcar. No es una optimización:
es lo que hace que la fecha signifique algo.

Si la cascada pisara la fecha de todos los descendientes, una tarea que alguien
borró la semana pasada quedaría con la fecha del día en que se borró el proyecto,
y una restauración del proyecto la devolvería junto con las demás. Con la fecha
propia intacta, las dos decisiones se distinguen. Hay una prueba que lo fija.

### Una sola marca de tiempo por operación

Todos los descendientes que caen con el padre comparten el instante exacto. Es lo
que permitirá, el día que exista restaurar, recuperar exactamente el conjunto que
cayó junto —y no lo que estuviera marcado en un rango difuso de milisegundos.

### `deleteTask` deja de hacerlo a mano

Recorría el subárbol con `collectDescendantIds` y lo marcaba con `updateMany`.
Funcionaba para las subtareas, pero `updateMany` no pasa por el gancho de
borrado de la extensión, así que los bloqueos y comentarios de esas tareas
quedaban sueltos.

Pasa a llamar `delete`, y el subárbol lo resuelve la misma recursión que todo lo
demás. Dos mecanismos para lo mismo eran uno de más, y el que sobraba era el que
cubría menos.

## Risks / Trade-offs

- **Un borrado escribe muchas más filas.** Un roadmap con veinte proyectos de
  cincuenta tareas toca miles. En los volúmenes actuales no es un problema —el
  proyecto más grande tiene decenas de tareas—, pero deja de ser una operación
  barata y conviene saberlo antes de que alguien lo llame en un bucle.

- **La tabla de cascadas puede quedar desactualizada.** Si alguien agrega una
  relación `onDelete: Cascade` y no la agrega acá, vuelve el mismo bug para esa
  relación. Mitigado con el comentario en la tabla y con que la lista completa
  se puede regenerar del esquema con una lectura.

- **Los huérfanos que ya existen no se corrigen solos.** El cambio evita que se
  produzcan nuevos; los que ya están sueltos hay que buscarlos.

## Migration Plan

No hay migración de esquema. Sí hay que **reparar los huérfanos existentes**:
registros vivos cuyo padre está marcado como eliminado. Se los busca con una
consulta por cada relación de la tabla y se los marca con la fecha de eliminación
de su padre, que es la que les habría correspondido.
