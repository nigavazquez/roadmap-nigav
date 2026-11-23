## Context

En `src/modules/users/` hay tres caminos sobre una persona:

- **Alta** (`createInvitedUser`): si el correo es de alguien borrado, responde
  409 "restore them instead of creating them again".
- **Baja** (`deactivateUser`): pone `isActive = false` después de reasignar su
  trabajo. `reactivateUser` la revierte.
- **Borrado** (`deleteUser`): pone `deletedAt`. Se ofrece sólo sobre alguien
  inactivo, con un botón **Delete** que no pide confirmación.

El borrado no tiene inversa. El padrón (`listAllUsers`) filtra lo borrado, así
que la persona no aparece en ningún lado, y el correo sigue tomado porque el
único de `User.email` no es parcial (está documentado en el esquema y en
`deleteUser`, y se mantiene).

## Goals / Non-Goals

**Goals:**

- Que un administrador recupere a una persona borrada desde la interfaz, en el
  mismo lugar donde se topa con ella: el alta.
- Que pueda corregir el nombre de cualquier persona del padrón.
- Que borrar sea una decisión explícita.

**Non-Goals:**

- Liberar el correo al borrar, o permitir dos filas con el mismo correo.
- Una pantalla o filtro de "personas borradas".
- Restaurar o renombrar desde el servidor MCP.
- Devolverle el trabajo que se reasignó en la baja: restaurar no deshace el plan
  de baja, igual que reactivar.

## Decisions

**Restaurar desde el alta, con los datos del formulario.** El administrador
llega a la persona borrada queriendo darla de alta: ya escribió nombre, rol,
squad y proyectos. Restaurar aplica esos datos, como haría el alta, y la deja
activa. La alternativa —restaurarla tal como estaba, inactiva, y después
reactivarla y corregirla— son cuatro pasos para llegar a lo mismo, y en el caso
real dejaría un rato a "Julián Ríos" con el correo de Leo en el padrón.

- Si el nombre del formulario viene vacío, se conserva el que tenía.
- `isPlaceholder` no se toca: si nunca ingresó, sigue sin haber ingresado.
- Las cuentas vinculadas (`Account`) no se tocan.

**La persona se identifica por correo, no por un id que manda el cliente.**
`restoreUser` recibe el mismo formulario del alta y busca por correo una fila
con `deletedAt` puesto. Es la identidad que el formulario ya trae, y no deja
apuntar a otra fila desde la interfaz.

**El alta distingue a la persona borrada con un error propio.** Hoy es un
`AppError("CONFLICT")` con texto. Pasa a ser `DeletedUserConflictError`, que
lleva nombre y fecha de borrado. `inviteUserAction` lo traduce a un estado con
`restorable: { name, deletedAt }`, y el diálogo muestra el panel de
restauración en vez del texto. El mensaje sigue igual para los demás clientes.

**Avisar cuando restaurar cambia el nombre.** Si el nombre del formulario no es
el que tenía la persona borrada, el panel lo dice: "se restaura como Leo
Vargas; estaba como Julián Ríos". Lo que esa fila hizo antes —comentarios,
auditoría— pasa a mostrarse con el nombre nuevo, y es el administrador quien
sabe si eso es corregir un error o mezclar dos personas.

**Auditoría.** Restaurar deja un renglón `RESTORE` sobre `User`, con el nombre
anterior y el nuevo. Los cambios de rol y squad que vengan con la restauración
quedan con su propio renglón, igual que si se hicieran desde la lista, porque
el squad tiene su requisito de auditoría y no conviene esconderlo.

**Nombre editable en la lista.** Un campo que se edita en el lugar, sobre el
nombre de la fila, como el rol y el squad. `setUserName` rechaza el vacío (el
nombre se puede corregir, no borrar) y lo recorta a 120 caracteres. Queda un
renglón `UPDATE` con `field: "name"`. Un administrador puede corregir el suyo:
el nombre no da permisos.

**Confirmar el borrado con un diálogo.** Usa el `Dialog` que ya usa la baja. Dice
qué pasa y qué no, y que la persona se recupera desde **Invite user** con el
mismo correo.

## Risks / Trade-offs

- [Restaurar le pega el historial de una fila a otra persona] → El aviso de
  cambio de nombre. Si la fila tenía trabajo de otra persona, hay que moverlo
  antes; eso queda fuera de este cambio y se hace a mano.
- [El nombre lo pisa Google al ingresar] → Auth.js no reescribe el nombre de un
  usuario que ya existe al vincular la cuenta, así que lo que corrige un
  administrador se mantiene.
- [Un administrador restaura sin querer] → Es un segundo botón, explícito, dentro
  de un panel que dice a quién restaura.
