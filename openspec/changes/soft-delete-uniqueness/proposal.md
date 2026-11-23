## Why

Un registro borrado sigue ocupando su nombre. Se reprodujo en producción: se creó
un squad llamado "Platform", no apareció en ninguna pantalla porque quedó marcado
como eliminado, y al intentar crearlo de nuevo la aplicación respondió que ya
existe uno con ese nombre. Desde el lado de quien lo usa: *"no lo veo, pero me
dice que ya existe"*, y no hay forma de salir de ese estado desde la interfaz.

No es un caso raro ni un descuido de un modelo: **nueve entidades tienen borrado
lógico y alguna restricción de unicidad**, así que la trampa está en todas. La más
inminente es la del roadmap, que es único por squad y período: borrar el roadmap
de un trimestre bloquea volver a crearlo para ese mismo trimestre.

## What Changes

- **Un registro eliminado deja de bloquear la creación de uno nuevo con la misma
  identidad.** Es la regla de fondo, y vale para las nueve entidades afectadas.
- **La aplicación deja de responder algo que contradice lo que muestra.** Hoy dice
  "ya existe" sobre algo invisible. Pasa a ofrecer un camino: restaurar lo
  eliminado, o crear uno nuevo.
- **Se distingue borrar algo de lo que nada depende, de borrar algo con historia
  detrás.** Para una entidad de configuración sin dependientes, marcarla como
  eliminada y guardarla para siempre no protege nada y sí estorba.
- Se documenta por qué la solución no es la misma para todas: cuatro de las
  entidades usan su clave de unicidad para reconciliar importaciones, y ahí la
  restricción cumple una función que no se puede quitar sin romper el re-sync.

## Capabilities

### New Capabilities

Ninguna. El borrado lógico ya es parte de una capacidad existente; lo que falta es
lo que promete sobre la unicidad.

### Modified Capabilities

- `access-and-audit`: el requisito de borrado lógico dice que los registros se
  marcan y se excluyen de las lecturas, pero no dice nada sobre qué pasa con su
  identidad. Se completa: un registro excluido de las lecturas no puede impedir
  crear otro con la misma identidad, y cuando la implementación no lo permita, la
  aplicación tiene que ofrecer una salida en vez de un error que contradice lo que
  se ve.

## Impact

- **Base de datos:** una migración por cada entidad donde la restricción pase a
  valer sólo sobre lo no eliminado. No cambia ninguna columna ni se pierde dato.
- **Código:** el alta de las entidades con nombre pasa a detectar el registro
  eliminado y ofrecer restaurarlo. El borrado de entidades de configuración sin
  dependientes pasa a ser definitivo.
- **Riesgo principal:** cuatro entidades usan su clave compuesta para reconciliar
  importaciones. Cambiar la forma de la restricción ahí puede romper el re-sync de
  Azure DevOps y la carga masiva de la wishlist, que son seis lugares del código.
  Es el motivo de que la propuesta no aplique una única solución a las nueve.
- **Riesgo secundario:** que borrar pase a ser definitivo en algunos casos reduce
  la recuperabilidad. Se acota a entidades de configuración sin nada que dependa
  de ellas, y la auditoría sigue registrando quién borró qué.
- **Datos existentes:** se purgaron a mano los dos squads que estaban en ese
  estado. Conviene revisar si quedan registros eliminados bloqueando identidades
  en las otras ocho entidades antes de aplicar la migración.
