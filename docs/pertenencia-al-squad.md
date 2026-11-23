# Pertenencia al squad: por qué la columna estaba vacía

`User.squadId` es la **única** declaración de pertenencia de una persona: con
quién trabaja —a quién ofrece el selector de responsable, entre quiénes se
reparte la capacidad— y también qué ve, porque su tribu se deriva de
`Squad.tribes`.

No siempre fue así. Este documento cuenta las dos cosas que pasaron, en orden:
primero que la columna existía y **nadie la escribía**, y después que había un
segundo campo, `User.tribe`, que declaraba por separado algo que ya se podía
deducir. Las secciones de abajo están en orden cronológico, así que las primeras
describen un estado que ya no existe.

## Lo que se encontró

El síntoma fue el filtro de responsable del Kanban: con el squad **Platform**
activo, el desplegable listaba a toda la organización. No era el filtro.

`splitBySquad` (`src/lib/people.ts:27-40`) separa a la gente en "los del squad" y
"el resto", y tiene un fallback deliberado: si el squad no tiene **ningún**
miembro, muestra a todos y omite el encabezado del grupo. Fue pensado para un
padrón cargado a medias. Se estaba usando con un padrón vacío del todo, y por eso
era el camino normal en vez de la excepción.

Ningún camino de escritura toca `squadId`:

| Camino | Escribe `squadId` |
|---|---|
| `prisma/seed.ts` (upsert de admins) | no — sólo `role` e `isActive` |
| `createInvitedUser` (`src/modules/users/service.ts`) | no |
| Formulario de invitación (`invite-user-button.tsx`) | no — pide tribu |

El daño mayor no era el selector sino la capacidad: `listSquadMembers`
(`src/modules/capacity/queries.ts`) filtra por squad **sin** fallback, así que con
un squad elegido devolvía cero personas. La pantalla no mostraba de más: no
mostraba nada, y una lista vacía se lee igual que "nadie tiene horas cargadas".

## Línea de base (31/08/2026, base de desarrollo local)

Medido sobre `localhost:55432`, que es una base de desarrollo con datos de prueba
—incluye squads `ZZZCASC-*` que dejaron las pruebas de borrado en cascada—, no el
padrón de producción:

| Número | Antes | Después del backfill |
|---|---|---|
| Usuarios activos | 8 | 8 |
| Activos **sin** squad | **8** (100 %) | 4 (50 %) |
| Squads reales activos | 6 | 6 |
| Squads con al menos un miembro | **0** | 1 (Platform, 4 personas) |

Las 4 que siguen sin squad son los administradores, que no tienen trabajo
cargado en ningún roadmap: el backfill las reportó como "sin señal" en vez de
inventarles uno. Se asignan a mano desde `/admin/users`, que ahora tiene la
columna para hacerlo.

De paso: en ese momento `tribe` también estaba vacío para las 8 personas, y con
tribu nula no se aplicaba límite —era el caso de administración—, así que nadie
veía un alcance recortado y el problema del squad se veía solo. Ese default se
invirtió después; ver la sección siguiente.

**Pendiente**: el mismo conteo contra producción, que es donde se sacó la captura
del síntoma y donde el padrón es más grande. No se pudo hacer al escribir esto.

## La tribu se deriva, no se declara (31/08/2026)

Al preparar la apertura al equipo apareció que la persona declaraba **dos**
pertenencias, `tribe` y `squadId`, y que en el formulario se leían como
redundantes. Lo son en tres de las cuatro tribus, que son 1:1 con su squad. No lo
son en la cuarta:

```
Platforms  →  Cloud, Infraestructura IT, Platform   ← 3 squads
```

Se resolvió dejando **el squad** como única declaración y derivando la tribu desde
`Squad.tribes`. La dirección importa: `squad → tribu` siempre tiene respuesta;
`tribu → squad` es ambigua para Platforms. Quedarse con la tribu habría vuelto
indistinguibles a esos tres squads —el filtro de responsable de Platform
ofreciendo gente de Cloud, la capacidad sumando las horas de los tres— que es el
problema de arriba, un grano más grueso.

Y se invirtió el default: **sin squad ya no se ve todo, se ve nada**. La vista de
toda el área pasa a salir del rol de administración. "Ver todo" era lo que
quedaba cuando un campo estaba vacío, y ese campo estuvo vacío por omisión durante
meses.

### Chequeos previos al despliegue

Estos cuatro números hay que mirarlos **en el entorno real** antes de aplicar el
cambio. Corridos sólo en desarrollo no dicen nada: acá la columna `tribe` está
vacía para las 8 personas, así que el tercero da siempre "ok" por vacuidad.

En producción, como en el runbook:
`docker compose exec -T postgres psql -U postgres -d roadmap -c "<consulta>"`

**1. Quién quedaría sin ver trabajo** (activos sin squad; los de rol ADMIN no
cuentan, siguen viendo todo por su rol):

```sql
SELECT COALESCE(s.name,'SIN SQUAD') AS squad, u.role, count(*)
FROM "User" u LEFT JOIN "Squad" s ON s.id = u."squadId"
WHERE u."isActive" GROUP BY 1,2 ORDER BY 1,2;
```

**2. Quién pierde la escritura** por el techo de tribu — miembros de un proyecto
cuya tribu no es la suya:

```sql
WITH persona AS (
  SELECT u.id, COALESCE(u.name,u.email) AS quien, s.tribes AS sus_tribus
  FROM "User" u LEFT JOIN "Squad" s ON s.id = u."squadId" WHERE u."isActive"
)
SELECT p.quien, pr.name AS proyecto, rs.name AS squad_del_proyecto
FROM "ProjectMember" pm
JOIN persona p ON p.id = pm."userId"
JOIN "Project" pr ON pr.id = pm."projectId" AND pr."deletedAt" IS NULL
JOIN "Roadmap" r ON r.id = pr."roadmapId" AND r."deletedAt" IS NULL
JOIN "Squad" rs ON rs.id = r."squadId"
WHERE p.sus_tribus IS NULL OR NOT (p.sus_tribus && rs.tribes);
```

Si sale alguien, **no se debilita el techo**: se declara esa tribu en su squad.

**3. La columna contra la derivada** — el que decide si se puede borrar
`User.tribe`. Cualquier fila en `DIFIEREN` es un dato mal cargado y hay que
resolverlo **antes** de la migración:

```sql
SELECT COALESCE(u.name,u.email) AS quien, u.tribe AS columna,
       array_to_string(s.tribes,',') AS derivada,
       CASE WHEN u.tribe IS NULL THEN '—'
            WHEN s.tribes @> ARRAY[u.tribe] THEN 'ok'
            ELSE 'DIFIEREN' END AS veredicto
FROM "User" u LEFT JOIN "Squad" s ON s.id = u."squadId"
WHERE u."isActive" ORDER BY 4 DESC;
```

**4. A cuántos les cambia el rol**: `SELECT role, count(*) FROM "User" WHERE
"isActive" GROUP BY 1;`

Medido en desarrollo el 31/08/2026: 4 sin squad (las 4 con rol ADMIN, así que
ninguna pierde acceso), 0 miembros de proyecto fuera de su tribu, 0 filas
`DIFIEREN` —por vacuidad—, y **0 usuarios con rol MANAGER**, o sea que el
renombre a Stakeholder no toca ninguna fila acá.

## La regla de deducción del backfill

Poblar 8 filas a mano es trivial; poblar el padrón de producción no, y hacerlo a
ojo es peor que no hacerlo. El backfill (un script de una sola vez, ya retirado) dedujo el squad de
**dónde trabaja** cada persona, contando señales:

1. **Lidera el squad** (`Squad.leadId`) — decide sola, sin contar el resto.
2. **Membresía de proyecto** (`ProjectMember` → `Project` → `Roadmap.squadId`), peso 3.
3. **Dueño de proyecto** (`Project.ownerId` → …), peso 2.
4. **Asignación de tarea** (`TaskAssignee` → `Task` → …), peso 1.

Los pesos dicen qué tan declarativa es cada señal. Estar en el equipo de un
proyecto es pertenencia; que te asignen una tarea suelta puede ser una
colaboración de paso. Ser dueño queda en el medio, porque a veces el dueño es
sólo quien dio el proyecto de alta.

Gana el squad con más señales, **pero sólo si concentra al menos el 60 %**. Si no
llega, la persona no se asigna y sale en el reporte como ambigua con su
distribución impresa.

El margen es el punto. Quien reparte su trabajo 51/49 entre dos squads no "es"
del primero, y escribirle uno igual convierte una duda en un dato que después
nadie vuelve a mirar. Es la misma postura que ya toma la capacidad al no
inventar estimaciones cuando no hay horas cargadas.

Además, si la persona tiene tribu y el squad ganador no la incluye en
`Squad.tribes`, tampoco se asigna: eso significa que la tribu o el squad están
mal cargados, y un backfill no es el lugar para decidir cuál de los dos.

Corre en seco por defecto, no pisa lo cargado a mano salvo `--overwrite`, y cada
escritura deja auditoría con actor nulo — que es la forma honesta de decir que el
dato lo puso un proceso y no una persona.

## Qué cambió para el equipo (31/08/2026)

Tres cosas que conviene avisar **antes** de que la gente entre:

**1. Ahora se declara el squad, y nada más.** El campo Tribu desapareció del alta
y del listado. La tribu —que es lo que define qué ve cada uno— se calcula desde
las tribus que declara el squad. Un campo menos que mantener y ninguna forma de
que los dos se contradigan.

**2. Sin squad no se ve trabajo.** Antes era al revés: quien no tenía tribu veía
todo. Era el peor default posible, porque el permiso más amplio se otorgaba solo,
por no completar un campo. Ahora la vista de toda el área sale del rol de
administración, que es una decisión que alguien toma. Quien entre sin squad ve un
aviso que lo explica, no catorce pantallas vacías.

**Consecuencia operativa**: hay que asignarle squad a todo el padrón **antes** de
desplegar, o la gente entra y no ve nada. El backfill lo hace y reporta a quién
no pudo resolver.

**3. El rol "Consulta / Gerencia" pasa a llamarse "Stakeholder"**, y el nombre
dice la regla: mira y no toca. No modifica tareas, ni proyectos, ni prioridades,
ni siquiera si figura como líder de un proyecto — el rol global corta antes que
el rol por proyecto.

Conserva **una** escritura: dar de alta un pedido en el embudo de demanda. Es
deliberado. Un pedido es una solicitud para que otro lo priorice, no una
modificación del plan, y quienes tienen este rol son justamente los líderes de
área que levantan los pedidos. Sacárselo los dejaría sin poder pedir nada.

### Y una que no se ve pero importa

**La tribu ahora también limita lo que se escribe.** Antes limitaba sólo la
lectura: alguien miembro de un proyecto de otra tribu recibía "no existe" al
pedir el detalle de una tarea y sin embargo podía modificarla. Trece herramientas
del servidor MCP escribían, cuatro miraban el alcance y nueve no.

El techo se aplica ahora en `assertCan` —el único lugar por donde pasan la
aplicación y el MCP—, así que una operación nueva lo hereda sin que nadie se
acuerde de agregarlo. Y responde **"no existe"** y no "no tenés permiso": decir
"existe pero no podés verlo" ya confirma que ese identificador corresponde a
algo.

Pertenecer a un proyecto habilita **qué** se puede hacer; el alcance define
**hasta dónde**. Si alguien tiene que trabajar en otra tribu, lo que corresponde
es que su squad declare esa tribu, no que la escritura esquive el límite.
