# Trabajo huérfano de las bajas anteriores

Desde que la baja de una persona resuelve su trabajo en el mismo acto
(`openspec/specs/access-and-audit`, requisito "La baja de una persona no deja
trabajo huérfano"), no se generan huérfanos nuevos. Pero los que dejaron las
bajas anteriores siguen ahí: hasta ese cambio, desactivar a alguien era escribir
un booleano, y todo lo que tenía a su nombre se quedaba apuntándole.

Este documento no los limpia. Los cuenta, que es el paso que hay que dar antes de
decidir qué se hace con ellos.

## La consulta

Devuelve una fila por persona dada de baja que todavía tiene trabajo vigente a su
nombre, con el desglose por tipo. El criterio es el mismo que usa el inventario
del diálogo de baja (`listOrphanWorkFor` en `src/modules/users/queries.ts`): sólo
trabajo **vigente**, nada eliminado.

```sql
WITH inactivos AS (
  SELECT id, name, email
  FROM "User"
  WHERE "isActive" = false AND "deletedAt" IS NULL
)
SELECT
  u.name,
  u.email,
  (SELECT count(*) FROM "Project" p
     WHERE p."ownerId" = u.id AND p."deletedAt" IS NULL)          AS proyectos,
  (SELECT count(*) FROM "Roadmap" r
     WHERE r."ownerId" = u.id AND r."deletedAt" IS NULL)          AS roadmaps,
  (SELECT count(*) FROM "TaskAssignee" ta
     JOIN "Task" t ON t.id = ta."taskId"
     WHERE ta."userId" = u.id AND t."deletedAt" IS NULL
       AND t.status NOT IN ('COMPLETED', 'CANCELLED'))            AS tareas,
  (SELECT count(*) FROM "Blocker" b
     WHERE b."ownerId" = u.id AND b."deletedAt" IS NULL
       AND b.status <> 'RESOLVED')                                AS bloqueos,
  (SELECT count(*) FROM "Kpi" k
     WHERE k."ownerId" = u.id AND k."deletedAt" IS NULL)          AS kpis,
  (SELECT count(*) FROM "McpCredential" c
     WHERE c."userId" = u.id)                                     AS credenciales,
  (SELECT count(*) FROM "SprintCapacity" sc
     JOIN "Sprint" s ON s.id = sc."sprintId"
     WHERE sc."userId" = u.id AND s."endDate" >= now())           AS horas_en_sprints,
  (SELECT count(*) FROM "ProjectMember" pm
     WHERE pm."userId" = u.id)                                    AS membresias
FROM inactivos u
ORDER BY proyectos + roadmaps + tareas + bloqueos + kpis DESC,
         u.name;
```

Para quedarse sólo con quienes tienen algo pendiente, envolver la consulta y
filtrar por la suma; con el padrón actual la lista entra en una pantalla y no
hace falta.

## Cómo leerla

Las tres últimas columnas —`credenciales`, `horas_en_sprints`, `membresias`— son
las que hoy la baja resuelve sin preguntar. Que tengan valores distintos de cero
en una persona inactiva significa que su baja es anterior al cambio.

`credenciales` es la que conviene mirar primero. Una credencial de alguien que ya
no está no otorga acceso —el servidor MCP verifica `isActive` al resolver el
actor, ver `mcp/context.ts`—, pero es una fila viva que depende de que esa otra
verificación no se caiga. Vaciarla es un `DELETE` sin decisión de por medio.

Las primeras seis sí son decisiones: cada fila es trabajo que alguien tiene que
adoptar o que hay que declarar sin responsable. No hay forma de resolverlas desde
la interfaz sin volver a activar a la persona, dar de baja de nuevo y usar el
diálogo. Si la lista resulta corta, ése es el camino más barato; si es larga, hay
que decidir aparte si vale la pena una pantalla de limpieza.
