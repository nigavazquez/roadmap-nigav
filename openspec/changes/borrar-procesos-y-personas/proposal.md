## Why

Los listados de administración acumulan filas que ya no representan nada. Un
proceso que se creó para probar queda en el catálogo de su tribu para siempre, y
una persona que se fue sigue apareciendo en el padrón aunque esté inactiva. Las
dos pantallas ofrecen hoy una sola salida —retirar un proceso, desactivar a una
persona—, y esa salida está pensada para algo que sigue existiendo, no para algo
que nunca tuvo que estar o que ya no está.

El resultado es que la lista se vuelve un cementerio y deja de servir para lo
que existe: elegir. Quien crea un proyecto ve procesos de prueba entre los
reales, y quien asigna trabajo recorre gente que no trabaja más acá.

## What Changes

- Un proceso **se puede borrar**, además de retirarse, y la acción la ofrece la
  aplicación a quien conduce la tribu.
- **Sólo se puede borrar un proceso del que no nació ningún proyecto.** Si algún
  proyecto salió de él, la única salida es retirarlo: su definición es lo que
  explica de qué están hechos esos proyectos, y borrarla los dejaría huérfanos.
- Una persona **se puede borrar**, además de desactivarse, y deja de aparecer en
  el padrón.
- **El linaje no se toca.** Lo que esa persona creó, comentó, cerró o tiene
  asignado sigue atribuido a ella, y su correo sigue reservado. Borrar saca de
  la lista; no borra la historia ni libera la identidad.
- Las dos acciones son **borrado lógico**, como todo lo demás en el sistema, y
  quedan en la auditoría.

No hay cambios que rompan nada: retirar y desactivar siguen existiendo tal cual,
y son la salida correcta para lo que sí estuvo en uso.

## Capabilities

### New Capabilities

Ninguna. El cambio expone, sobre capacidades que ya existen, una acción que el
modelo de datos ya soporta: `ProcessTemplate` y `User` ya tienen `deletedAt`, y
el borrado lógico ya es un requisito de `access-and-audit`.

### Modified Capabilities

- `project-templates`: el catálogo de procesos admite borrar, con la condición
  de que ningún proyecto haya nacido del proceso.
- `access-and-audit`: el padrón admite borrar una persona, y queda dicho que eso
  no altera a quién se le atribuye el trabajo ni libera su correo.

## Impact

- **Dominio**: el servicio de plantillas de proceso y el de personas.
- **Aplicación**: la pantalla de procesos en configuración y el padrón en
  administración. La acción nueva convive con la que ya está.
- **Permisos**: ninguno nuevo. Borrar un proceso usa `template:manage`, que ya
  tiene el Technical Lead; borrar una persona es del ADMIN, como su alta.
- **Auditoría**: una entrada por cada borrado, con el actor.
- **Lo que NO cambia**: las consultas que ya filtran por `deletedAt` siguen
  igual, así que lo borrado desaparece de los listados sin tocar una sola vista.
