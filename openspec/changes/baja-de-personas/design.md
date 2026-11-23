## Context

La baja de una persona hoy es `setUserActive(id, false)`: un `update` de un
booleano y un renglón de auditoría (`src/modules/users/service.ts:204`). Alcanza
para cerrarle la puerta —`getCurrentUser` devuelve `null` para inactivos— y para
sacarla de los selectores, porque `listActiveUsers` filtra por `isActive`.

Lo que no alcanza es para el trabajo. Las relaciones que apuntan a una persona no
saben de `isActive`: `Project.ownerId` sigue apuntando, `TaskAssignee` sigue
teniendo su fila, y `McpCredential` sigue validando un token contra un `userId`
que ya no debería poder hacer nada. Esto último no es cosmética: el servidor MCP
resuelve el actor con `effectiveRole` y sí verifica `isActive`
(`mcp/context.ts:66`), así que la credencial no otorga acceso — pero la fila queda
viva, y una credencial revocada explícitamente es mejor que una que depende de que
otra verificación no se caiga.

## Goals / Non-Goals

**Goals:**

- Que quien da de baja a alguien vea, en ese momento, todo lo que queda sin dueño.
- Que resolverlo sea parte del mismo acto y no una tarea que alguien recuerde
  después.
- Que lo que no es una decisión se resuelva solo.
- Que el historial no se toque.

**Non-Goals:**

- Borrar la fila de la persona. El correo queda reservado por las razones que ya
  están escritas en el esquema (`prisma/schema.prisma:164`).
- Usar `deletedAt` para la baja. Ver más abajo.
- Reasignar automáticamente por alguna regla —al líder, al que más carga tenga—.
  Quién se hace cargo de qué es una decisión de personas.
- Tocar el flujo de invitación ni el de restauración.

## Decisions

### La baja sigue siendo `isActive`, no `deletedAt`

`User` tiene la columna y está en `SOFT_DELETE_MODELS` (`src/lib/prisma.ts:23`),
así que `prisma.user.delete()` haría un borrado lógico. No es lo que queremos:
`deletedAt` lo saca de **todas** las lecturas, incluida la propia lista de
`/admin/users`, y entonces no hay desde dónde reactivarlo. Una persona dada de
baja tiene que seguir a la vista de la administración, tachada pero presente.

`deletedAt` queda para lo que ya cubre: el alta equivocada que nunca hizo nada, si
algún día se expone. Son dos operaciones distintas y conviene que sigan
llamándose distinto.

### Tres tratamientos, y la diferencia es si hay algo que decidir

- **Se pregunta** por lo que tiene una persona atrás: proyectos, roadmaps y
  pedidos de los que es dueño, y sus tareas sin terminar (todo lo que no está en
  `COMPLETED` ni `CANCELLED`). Reasignar o dejar sin responsable, ítem por ítem.
- **Se hace solo** lo que no es una decisión: revocar credenciales MCP, borrar la
  capacidad declarada en sprints abiertos, dar de baja las membresías. Preguntar
  acá sería pedirle a alguien que confirme lo obvio, y una pregunta que siempre
  se contesta igual entrena a no leerla.
- **No se toca** lo que es historia: comentarios, bitácora del agente,
  `ActivityLog`. El trabajo cambia de manos; quién lo hizo, no.

### El diálogo es sobre trabajo abierto, no sobre todo lo que tocó

Una persona con dos años en la casa figura en cientos de tareas cerradas. Si el
inventario las trajera, el diálogo sería ilegible y la baja se volvería algo que
nadie quiere hacer. El corte es el trabajo **vigente**: lo que alguien va a tener
que seguir la semana que viene.

### Una baja, un evento de auditoría

Reasignar quince cosas produciría quince renglones que no se leen como lo que
son. Se registra un evento de baja con el resumen de lo que se movió, y las
reasignaciones cuelgan de ahí. La pregunta que el registro tiene que poder
contestar es "¿qué pasó cuando se fue fulano?", y esa se contesta con un renglón,
no con quince.

### La operación es transaccional

Reasignar catorce cosas y fallar en la quince dejaría a la persona activa con la
mitad del trabajo movido, que es peor que no haber empezado. Todo el plan —las
reasignaciones, las revocaciones y el `isActive: false`— va en una transacción.

## Risks / Trade-offs

- **Dar de baja se vuelve más lento** → Es el punto. Hoy es un clic que parece
  completo y no lo es. Para alguien sin trabajo encima el diálogo no aparece.

- **El inventario puede quedar viejo entre que se abre y se confirma** → La
  transacción vuelve a leer y, si algo cambió, rechaza y muestra el inventario de
  nuevo en vez de aplicar un plan sobre datos que ya no son.

- **Reasignar en masa a una sola persona** → El camino cómodo es pasarle todo al
  primero de la lista, y eso mueve el problema en vez de resolverlo. No se
  previene por software; sí conviene que el diálogo muestre a quién se le está
  cargando cuánto.

- **Queda un cabo suelto: el trabajo huérfano que ya existe** → Este cambio evita
  que se generen nuevos, no limpia los que dejaron las bajas anteriores. Hace
  falta una consulta que los liste, y decidir aparte qué se hace con ellos.
