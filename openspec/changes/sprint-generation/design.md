## Context

Los sprints existen como entidad y la aplicación los usa en todos lados —el
tablero filtra por sprint, la capacidad suma por sprint, la tarea deriva el suyo
de su fecha fin— pero **nadie los crea**. El único lugar que los escribe es el
importador de Azure DevOps.

El módulo lo refleja: `src/modules/sprints/` tenía un solo archivo, `queries.ts`.

La regla de numeración ya está definida y probada: Azure DevOps numera de corrido
desde el inicio del proyecto —el Sprint 43 es el 43° de la historia— y al importar
se renumera por año, donde el primero que arranca en enero es el 1.

## Goals / Non-Goals

**Goals:**

- Poder generar los sprints de un año sin depender de una importación.
- Que la generación y la importación produzcan la misma numeración.
- Que generar sobre un año ya poblado no rompa nada.

**Non-Goals:**

- Editar fechas de un sprint a mano. Si la cadencia cambia, se regenera.
- Cadencias distintas por squad. Hoy el equipo trabaja quincenal; cuando eso deje
  de ser cierto, se resuelve.
- Generar más de un año por vez.

## Decisions

### La cadencia sale del dominio, no de la pantalla

La duración del sprint y la regla de numeración se movieron del importador a las
funciones puras del dominio, junto al resto. Antes vivían en `scripts/`, que es
código que la aplicación no puede importar sin arrastrar el importador entero.

El importador las sigue usando, re-exportadas, para que las dos vías no puedan
divergir. Es lo mismo que se hizo con el cálculo de avance por subtareas.

### El ancla, y por qué no alcanza el calendario

El primer sprint de un año arranca **el primer lunes**. Es la regla más simple que
se puede explicar y no necesita configuración.

Pero si el squad ya tiene sprints —importados de Azure DevOps, donde las
iteraciones no tienen por qué caer en ese lunes— generar desde el calendario los
numeraría distinto, y como el número es único por squad y año, la mitad de la
generación fallaría.

Por eso la generación **se ancla a lo que ya hay**: se retrocede desde el sprint
más temprano usando su número, y desde ahí se completa la serie.

### El número guardado gana sobre el derivado

Al calcular el ancla se usa el número que está guardado, no uno recalculado a
partir de la fecha.

Es el autoritativo: es sobre el que está la restricción de unicidad y es el que la
gente ve en el tablero. Si se derivara y los dos discreparan —porque alguien
corrigió una fecha a mano, por ejemplo— la generación se numeraría distinto de lo
que ya está y chocaría.

### Los sprints no se solapan ni dejan huecos

Cada sprint termina el día anterior al arranque del siguiente. No es cosmético:
la tarea deriva su sprint de la fecha fin buscando el rango que la contiene, y con
huecos una fecha podría no caer en ninguno, o con solapamientos caer en dos.

### Eliminar exige que esté vacío

Un sprint con tareas dejaría trabajo sin período; uno con capacidad cargada
perdería horas que alguien declaró. En los dos casos se impide, como ya se hace
con un squad que tiene roadmaps.

## Risks / Trade-offs

- **Que las dos vías numeren distinto** → es el riesgo caro y se cubre con una
  prueba que, para cada sprint generado de tres años distintos, comprueba que la
  función que renumera lo importado le da el mismo número.

- **El primer lunes es una convención, no una verdad** → un squad que arranque sus
  sprints otro día va a querer otra cosa. Hoy se resuelve generando y borrando, o
  importando. Si aparece el caso, corresponde una fecha de inicio configurable por
  squad.

- **Regenerar no corrige fechas** → generar sobre un año poblado saltea lo que
  existe; no lo arregla. Si la cadencia quedó mal, hay que borrar y volver a
  generar, y borrar exige que estén vacíos.

## Open Questions

- **Qué pasa en el cambio de año.** Un sprint que arranca el 28 de diciembre
  pertenece a ese año, así que enero queda cubierto por él hasta que arranca el
  sprint 1 del año nuevo. Está bien definido, pero conviene mirarlo con datos
  reales la primera vez que ocurra.

- **Si la cadencia debe ser por squad.** Hoy es una constante del dominio. Se
  vuelve pregunta el día que un squad trabaje semanal.
