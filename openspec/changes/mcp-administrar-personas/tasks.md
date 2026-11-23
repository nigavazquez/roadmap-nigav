## 1. Las herramientas

- [x] 1.1 `list_people` en `mcp/tools.ts`: sólo lectura, devuelve correo, nombre,
      rol, squad y estado. Sin identificadores internos.
- [x] 1.2 `set_person_role`: recibe correo y rol, autoriza con
      `assertCan(actor, "user:manage")` y delega en `setUserRole`.
- [x] 1.3 `set_person_squad`: recibe correo y squad —por nombre, no por id— y
      delega en `setUserSquad`. Sin squad es un valor válido.
- [x] 1.4 Rechazar que quien opera se cambie el rol a sí mismo, con el mismo
      mensaje que da la pantalla.
- [x] 1.5 Errores accionables: correo inexistente, squad inexistente o de baja, y
      la advertencia al dejar a alguien sin squad.

## 2. Que se comporten como la aplicación

- [x] 2.1 Test de integración: un ADMIN reparte roles; un TECHNICAL_LEAD y un
      DEVELOPER son rechazados.
- [x] 2.2 Test: el cambio queda en `ActivityLog` con el valor anterior.
- [x] 2.3 Test: nadie se cambia el rol a sí mismo.
- [x] 2.4 Test: squad inexistente o dado de baja se rechaza; sin squad se acepta.
- [x] 2.5 Verificar que `tests/integration/mcp-inventory.test.ts` —si fija la
      lista de herramientas— contemple las tres nuevas.

## 3. Cierre

- [x] 3.1 Actualizar `docs/mcp.md` con las tres herramientas y con qué queda
      afuera a propósito.
- [x] 3.2 Correr `npm run lint`, los tests y
      `openspec validate --specs --strict`.
