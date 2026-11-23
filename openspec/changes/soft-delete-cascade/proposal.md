## Why

`onDelete: Cascade` lo ejecuta Postgres **al borrar la fila**. Como en esta
aplicación borrar se convierte en marcar, la fila nunca se va y la cascada nunca
corre. Hay once relaciones en cascada entre modelos con borrado lógico, y
ninguna se estaba cumpliendo.

Lo que eso produce, medido:

```
── borrado el PROYECTO ──
listado de proyectos : 0   ✓ desaparece
listado de tareas    : 1   ← queda
tablero              : 1   ← queda
horas en el backlog  : 40  ← siguen contando

── borrado el ROADMAP ──
sus proyectos siguen : 1
sus tareas siguen    : 1
```

El proyecto desaparece de su listado y su trabajo sigue en el tablero, sus
riesgos en el panel, sus hitos en el calendario y sus horas pesando en la
capacidad del período. Es peor que un dato de más: corrompe los números que la
herramienta existe para producir, y lo hace de forma invisible, porque lo que
falta es el proyecto y lo que se ve son las tareas.

`deleteTask` ya arrastraba su subárbol a mano, así que el patrón se conocía. Lo
que faltaba era aplicarlo en proyecto y roadmap — y no volver a olvidarlo.

## What Changes

- **Marcar un registro como eliminado arrastra lo que la base habría
  arrastrado.** Un roadmap se lleva sus proyectos; un proyecto sus fases,
  tareas, hitos, riesgos, bloqueos, KPIs y comentarios; una tarea su subárbol
  completo con los bloqueos y comentarios de cada una.
- **La regla vive en la extensión de borrado lógico, no en cada servicio.** Es
  la misma pieza que ya convierte borrar en marcar, y así vale para todo camino
  —la interfaz, el MCP, un script— sin que haya que acordarse en cada uno.
- **Lo que ya estaba eliminado conserva su propia fecha.** La cascada sólo
  alcanza a lo que está vivo, de modo que una tarea que alguien borró la semana
  pasada no queda indistinguible de las que cayeron con el proyecto.
- **`deleteTask` deja de arrastrar el subárbol a mano.** Pasa a usar el mismo
  mecanismo, con lo que además arrastra bloqueos y comentarios, que antes
  quedaban sueltos.

Lo que **no** cambia: qué se puede borrar y quién puede hacerlo. Y `AdHocRequest`
sigue sobreviviendo a su proyecto, porque su relación es `SetNull` y no cascada:
un pedido fuera de plan no desaparece porque se cancele el proyecto que lo
motivó.

## Capabilities

### Modified Capabilities

- `access-and-audit`: el requisito de borrado lógico dice que un registro
  eliminado deja de aparecer, pero no dice nada de lo que colgaba de él. Se
  completa.

## Impact

- **Base de datos:** ninguna migración. No cambian ni las columnas ni las
  restricciones; cambia cuándo se escribe `deletedAt`.
- **Código:** la extensión en `src/lib/prisma.ts` gana una tabla de cascadas
  copiada del esquema y la función que la recorre. `deleteTask` se simplifica.
- **Datos existentes:** los huérfanos que ya están sueltos **no** se corrigen
  solos. Hay que buscarlos y marcarlos, o seguirán apareciendo.
- **Riesgo:** un borrado ahora escribe muchas más filas. En los volúmenes
  actuales —el proyecto más grande tiene decenas de tareas— no es un problema,
  pero es un cambio de costo real y conviene tenerlo escrito.
