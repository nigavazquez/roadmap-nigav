## Context

Seis squads, seis calendarios de sprints idénticos. `generateSprintsForYear`
producía las mismas fechas y los mismos números para todos, y la unicidad
`(squadId, year, number)` permitía que existieran seis "Sprint 17 · 2026" sin
relación entre sí.

La consecuencia se ve al planificar: un sprint es una ventana de tiempo del área
—dos semanas de calendario, iguales para todos—, y modelarlo como propiedad de
un squad impide preguntar qué pasa en esa ventana sin recorrer los seis.

## Goals / Non-Goals

**Goals**

- Un calendario de sprints por año para toda el área.
- Que el acotamiento por squad siga funcionando donde tiene sentido: la
  capacidad, la cobertura y el listado de trabajo de un squad son los suyos.

**Non-Goals**

- Conservar los sprints ya cargados. Ver "Migración de datos".
- Tocar el ritmo de dos semanas ni el origen de la numeración.
- Habilitar calendarios distintos por squad como excepción. Si algún squad
  necesitara otro ritmo, es un cambio aparte y con otra forma —no volver a
  duplicar el calendario entero.

## Decisions

### El sprint se identifica por año y número

`@@unique([year, number])`. Es la clave natural: "Sprint 17 de 2026" nombra una
ventana de tiempo sin ambigüedad. El nombre visible se deriva de ahí y no es
único por sí mismo.

### El acotamiento se mueve del sprint a la tarea

Antes, "la capacidad de mi squad" se conseguía filtrando sprints por squad.
Ahora se filtra el trabajo:

```ts
tasks: {
  where: {
    status: { in: [...OPEN_STATUSES] },
    ...(squadId ? { project: { roadmap: { squadId } } } : {}),
  },
}
```

El sprint es común; lo que se cuenta adentro sigue siendo lo propio. Esto
mantiene la promesa de `capacity-planning` intacta.

**Cuidado que costó una corrección:** el total de un Key Result o de una
cobertura no se acota, sólo lo que se atribuye al squad. Acotar el total hace
que "sin cobertura" pase a significar "sin cobertura de los míos", que es otra
afirmación.

### El anclaje usa el número guardado

Al regenerar un año que ya tiene sprints, hay que deducir dónde empezaba el
calendario para no renumerar lo existente:

```ts
anchor = new Date(primero.startDate.getTime() - (primero.number - 1) * SPRINT_MS);
```

Se usa `primero.number` —el guardado— y no un número derivado de las fechas. El
guardado es el que está en la clave única: si se derivara, un sprint que alguien
corrió de fecha a mano produciría un ancla distinta y la regeneración chocaría
contra la unicidad. Un test lo cubre.

### Validar existencia en vez de pertenencia

Fijar un sprint a mano validaba "pertenece a mi squad". Como ya no hay a qué
squad pertenecer, la validación pasa a ser "existe". Es menos restrictiva, pero
la restricción que se pierde protegía de un problema que ya no puede ocurrir:
no hay sprints ajenos.

## Migración de datos

La migración **borra los sprints y las capacidades cargadas**, y deja en backlog
las tareas que colgaban de ellos.

Fusionar seis calendarios en uno exigiría elegir cuál de los seis "Sprint 17"
sobrevive, y los seis tienen capacidades distintas cargadas. Cualquier elección
es arbitraria. En cambio la reconstrucción es exacta: la tarea conserva su fecha
fin, el sprint sale de la fecha fin, y regenerar el año devuelve cada tarea a su
lugar. Lo único irrecuperable son las capacidades por sprint, que en producción
hoy están vacías.

La migración emite un `RAISE NOTICE` con cuántas tareas quedan sin sprint antes
de borrar, para que quede constancia en el log del deploy.

Las tareas fijadas a mano (`sprintPinned`) también se liberan: el sprint que
alguien había elegido ya no existe. Vuelven a derivar por fecha, que es el
comportamiento por defecto.

## Risks / Trade-offs

**Hay que regenerar el calendario después de desplegar.** Hasta que se haga, todo
el trabajo aparece en backlog. Es visible y se arregla en un clic desde
Configuración, pero conviene hacerlo en el mismo momento del deploy.

**Se pierden las capacidades cargadas por sprint.** Mitigado porque hoy no hay
ninguna en producción; si las hubiera, este cambio necesitaría un paso previo de
exportación.
