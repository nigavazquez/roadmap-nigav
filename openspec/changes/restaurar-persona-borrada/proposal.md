## Why

Borrar a una persona del padrón no tiene vuelta atrás desde la aplicación. El
correo queda reservado a propósito, y el alta con ese correo responde "restore
them instead of creating them again", pero no hay dónde restaurarla: el padrón
no la muestra y ninguna acción saca el `deletedAt`. Pasó con
`lvargas@example.com`, que se cargó con el nombre de otra persona, se inactivó
y se borró de un clic, porque **Delete** no pide confirmación. Lo único que
quedaba era un `UPDATE` a mano en producción.

## What Changes

- **Restaurar desde el alta.** Cuando el correo que se invita es de una persona
  borrada, el diálogo de **Invite user** deja de ser un callejón: muestra a quién
  pertenece y ofrece **restaurarla con los datos del formulario** (nombre, rol,
  squad, proyectos). Vuelve activa, con su historial, y queda auditado.
- **Corregir el nombre** de una persona desde **Admin → Users**, sin recrearla.
  El cambio queda auditado.
- **Delete pide confirmación.** Antes de borrar se explica qué pasa: sale del
  padrón y de los selectores, su historial sigue siendo suyo, el correo queda
  reservado y se recupera desde **Invite user**.
- **No cambia:**
  - el correo sigue reservado al borrar (el único de `User.email` no se toca);
  - Delete sigue ofreciéndose sólo sobre alguien inactivo;
  - la baja (inactivar) y su plan de reasignación.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `access-and-audit`: se agrega cómo se borra y se restaura a una persona del
  padrón, y que su nombre se corrige sin recrearla.

## Impact

- **Código:**
  - `src/modules/users/service.ts`: `restoreUser` y `setUserName`; el alta
    distingue a la persona borrada con un error propio que lleva su id y nombre.
  - `src/modules/users/actions.ts`: `restoreUserAction`, `setUserNameAction`, y
    `inviteUserAction` devuelve a quién se puede restaurar.
  - `src/components/admin/invite-user-button.tsx`,
    `src/components/admin/user-row-controls.tsx`,
    `src/components/admin/user-offboarding.tsx`, `src/app/(app)/admin/users/page.tsx`.
- **Permisos:** todo es del ADMIN, igual que el alta y el borrado.
- **Base:** sin migración. `ActivityAction.RESTORE` ya existe.
- **Caso abierto:** `lvargas@example.com` se corrige con esto desde la interfaz,
  sin tocar la base a mano.
