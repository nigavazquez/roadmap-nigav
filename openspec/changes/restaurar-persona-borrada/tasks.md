## 1. Dominio

- [x] 1.1 `DeletedUserConflictError` con nombre y fecha de borrado; `createInvitedUser` lo lanza en vez del `AppError` con texto (mismo mensaje), y se corrige el comentario que dice que la app no elimina personas
- [x] 1.2 `restoreUser(input, actorId)`: busca por correo una fila borrada, saca `deletedAt`, la deja activa, aplica nombre (si viene), rol, squad y proyectos; auditoría `RESTORE` con nombre anterior y nuevo, y renglones propios para rol y squad cuando cambian
- [x] 1.3 `setUserName(id, name, actorId)`: rechaza vacío, recorta a 120, audita `UPDATE` con `field: "name"`

## 2. Acciones

- [x] 2.1 `inviteUserAction` devuelve `restorable: { name, deletedAt }` cuando el correo es de alguien borrado
- [x] 2.2 `restoreUserAction` (mismo formulario que el alta, sólo ADMIN)
- [x] 2.3 `setUserNameAction` (sólo ADMIN)

## 3. Pantalla

- [x] 3.1 Diálogo de alta: panel de restauración con a quién pertenece el correo, aviso si cambia el nombre, y botón **Restore**
- [x] 3.2 Nombre editable en la fila de **Admin → Users**
- [x] 3.3 **Delete** abre un diálogo de confirmación que explica qué pasa y cómo se recupera

## 4. Pruebas y cierre

- [x] 4.1 Tests contra base real: el alta sobre un borrado lanza `DeletedUserConflictError`; restaurar aplica el formulario, la deja activa, conserva el nombre si viene vacío, conserva su historial y no crea otra fila; auditoría de la restauración; restaurar un correo que no está borrado falla; `setUserName` audita y rechaza vacío
- [x] 4.2 `docs/MANUAL_USUARIO.md` §15: corregir el nombre, borrar y restaurar
- [x] 4.3 `typecheck`, `lint`, tests y `openspec validate --specs --strict` en verde — salvo `filtro-multi-sprint`, por datos de una corrida anterior en la base local, igual que en `main`
