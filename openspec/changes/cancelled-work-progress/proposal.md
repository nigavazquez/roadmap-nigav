## Why

Cancelar una tarea congela el avance del proyecto.

Una tarea cancelada conserva el avance que tenía —es el registro de hasta dónde
se llegó antes de delegarla a otro squad o descartarla— y el proyecto promedia
ese número junto con los demás. El resultado es un proyecto que no puede
terminar de terminar.

Medido en producción:

| Proyecto | Muestra | Le corresponde |
|---|---|---|
| VPN SSL Full Tunnel China - Argentina | 81 % | **100 %** |
| Nubimetrics data source | 25 % | **100 %** |
| Last-Mile LSP data source | 71 % | 83 % |

Dos de esos proyectos están terminados: no queda una sola tarea viva sin
completar. Uno muestra 25 %.

El sistema ya sabía la regla y la aplicaba en otro lado: la derivación del avance
de una tarea a partir de sus subtareas **descarta las canceladas**. Que las dos
funciones que derivan avance no coincidieran es el bug.

## What Changes

- **Lo cancelado deja de contar para el avance.** El de un proyecto sale del
  trabajo vivo; el de un roadmap, de los proyectos vivos.
- **Lo cancelado deja de estirar la línea de tiempo.** Una tarea que nadie va a
  hacer empujaba la fecha fin derivada del proyecto.
- **Lo cancelado conserva su propio avance.** Es información: dice hasta dónde se
  llegó. Lo que cambia es que no se promedia.

## Capabilities

### Modified Capabilities

- `task-management`: el avance derivado promete reflejar el estado del trabajo, y
  no dice qué pasa con lo que se decidió no hacer.

## Impact

- **Base de datos:** ninguna migración.
- **Código:** el cálculo del avance del proyecto y el del roadmap.
- **Datos existentes:** el avance **se guarda**, no se calcula al leerlo, así que
  los valores viejos siguen ahí hasta que algo los toque. Se agrega un script que
  los recalcula.
- **Riesgo:** que un proyecto suba de golpe y parezca un salto de trabajo. No lo
  es: es que deja de arrastrar lo que se decidió no hacer.
