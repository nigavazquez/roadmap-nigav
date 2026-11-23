## Context

Las dos pantallas ofrecen hoy una sola salida y las dos están pensadas para algo
que sigue existiendo:

- **Procesos** (`settings`): `Retire` marca `retiredAt` y saca la plantilla del
  selector de alta, sin tocar los proyectos que nacieron de ella.
- **Personas** (`admin`): la baja marca `isActive: false` y conserva todo.

El modelo ya soporta lo que falta: **`ProcessTemplate` y `User` ya tienen
`deletedAt`**, las consultas del padrón ya filtran por él, y el índice único del
nombre de plantilla es parcial —`WHERE "deletedAt" IS NULL`—, así que borrar
libera el nombre sin migración.

Y el borrado lógico ya es un requisito escrito de `access-and-audit`: *«el
sistema DEBE marcar los registros como eliminados en vez de borrarlos»*.

O sea que esto no agrega una capacidad: **expone una que el modelo ya tiene y la
aplicación nunca ofreció.**

## Goals / Non-Goals

**Goals:**

- Que los dos listados se puedan limpiar sin perder historia.
- Que la diferencia entre retirar y borrar quede clara en la pantalla, no sólo
  en la cabeza de quien la usa.
- Que borrar sea imposible cuando rompería algo.

**Non-Goals:**

- Borrado físico. No se elimina una fila de la base en ninguno de los dos casos.
- Liberar el correo de una persona borrada. Es lo contrario de lo que se busca.
- Permisos nuevos.

## Decisions

### La condición de borrado de un proceso es «nadie nació de vos»

No es el rol lo que protege, es la dependencia. Un Technical Lead tiene
`template:manage` y aun así no puede borrar el NPI, porque 24 proyectos salieron
de él y su definición es lo que explica de qué están hechos.

La alternativa era permitirlo con una confirmación fuerte. Se descarta: una
confirmación se acepta sin leer, y el daño acá es silencioso —los proyectos no
se rompen hoy, se vuelven inexplicables dentro de seis meses—.

**Cómo se cuenta**: proyectos que referencian esa plantilla, incluidos los
borrados lógicamente. Un proyecto borrado se puede restaurar, y restaurarlo
contra una plantilla que ya no existe deja el mismo agujero.

### Retirar y borrar conviven, y la pantalla dice cuál corresponde

Las dos acciones quedan en la fila. Cuando el proceso tiene proyectos, **borrar
no se ofrece** — no aparece deshabilitado con un cartel, directamente no está.
Un botón que nunca se puede apretar enseña a ignorar los botones.

La columna `PROJECTS` que ya está en la tabla es la que explica por qué: con 0,
se puede borrar; con 24, no.

### Borrar a una persona no toca nada de lo suyo

`deletedAt` en `User`, y nada más. Las consultas del padrón ya filtran, así que
desaparece de la lista y de los selectores sin tocar una vista.

Lo que **no** cambia, y es el punto entero:

- el correo sigue reservado por el único parcial del esquema, que es deliberado:
  liberarlo permitiría que un alta nueva conviva con la anterior y el historial
  de quién hizo qué quedaría partido en dos personas que son la misma;
- sus comentarios, su bitácora y su auditoría siguen a su nombre. El formateo de
  actividad resuelve el nombre por la relación, no por si está activa, así que
  esto ya funciona.

### Desactivar sigue siendo la opción por defecto

Borrar se ofrece **además** de desactivar, no en lugar de. Para alguien que se
fue de la empresa la semana pasada, la baja es lo correcto: sigue siendo parte
de la historia reciente y puede volver — y volver es restaurar, no crear de
nuevo.

Borrar es para lo que no tiene por qué estar en la lista: un alta equivocada,
alguien que nunca usó el sistema, una baja de hace dos años.

## Risks / Trade-offs

- **Alguien borra una plantilla que iba a usar** → Es recuperable: `deletedAt` se
  puede limpiar. No se expone como acción de pantalla porque el caso es raro y
  agregar «papelera» a dos entidades cuesta más de lo que ahorra; si pasa dos
  veces, se reconsidera.

- **El nombre liberado se reutiliza y confunde el historial** → Es el
  comportamiento correcto del índice parcial y ya estaba decidido para plantillas.
  La auditoría conserva cuál se borró y cuándo.

- **Se borra a alguien con trabajo asignado** → No se pierde: la tarea queda
  asignada a una persona que no está en la lista, que es exactamente el mismo
  estado que hoy produce una baja. El recorrido de reasignación de la baja de
  personas sigue siendo el camino recomendado, y conviene ofrecerlo antes de
  borrar.

## Migration Plan

No hay migración: las dos columnas existen y están en cero uso. El despliegue no
cambia nada hasta que alguien use la acción nueva.

Verificación sobre datos reales, en este orden:

1. Borrar el proceso `test` de la tribu Platforms, que tiene 0 proyectos y está
   retirado. Comprobar que desaparece del catálogo y que el NPI queda intacto.
2. Comprobar que el NPI **no ofrece** borrar, porque tiene 24 proyectos.
3. Borrar a una persona inactiva sin trabajo asignado, y comprobar que su
   historial sigue a su nombre.

## Open Questions

- ¿Borrar a una persona debería exigir que no tenga trabajo asignado, como
  borrar una plantilla exige que no tenga proyectos? Hoy se propone que no —la
  baja ya resuelve la reasignación y exigirlo obligaría a pasar por ese recorrido
  para limpiar un alta equivocada—, pero es la simetría que alguien va a pedir.
