import "server-only";
import type { GlobalRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/audit";
import { ALLOWED_DOMAIN } from "@/lib/auth/config";
import { AppError, NotFoundError, ValidationError } from "@/lib/errors";
import { orphanWorkFingerprint, type OrphanKind } from "./queries";

/**
 * El squad se resuelve contra el padrón, no contra un catálogo de texto: los
 * squads sí son una entidad, a diferencia de las tribus.
 *
 * Se rechaza el inactivo y el eliminado además del inexistente. Asignar a
 * alguien a un squad dado de baja lo dejaría fuera de todos los selectores sin
 * que nada avise, que es exactamente el silencio que este trabajo vino a cerrar.
 */
async function normalizeSquadId(
  raw: string | null | undefined
): Promise<string | null> {
  const id = (raw ?? "").trim();
  if (!id) return null;
  const squad = await prisma.squad.findFirst({
    where: { id, isActive: true, deletedAt: null },
    select: { id: true },
  });
  if (!squad) {
    throw new ValidationError("The chosen squad does not exist or was removed.");
  }
  return squad.id;
}

/** Deduplica y valida que los proyectos existan (evita errores de FK). */
async function validateProjects(projects: string[]): Promise<string[]> {
  const unique = Array.from(new Set(projects));
  if (unique.length > 0) {
    const found = await prisma.project.count({
      where: { id: { in: unique } },
    });
    if (found !== unique.length) {
      throw new ValidationError(
        "One of the selected projects no longer exists."
      );
    }
  }
  return unique;
}

/**
 * El alta se topó con una persona eliminada.
 *
 * Es un error propio y no un `AppError` con texto porque quien invita tiene que
 * poder ofrecer el camino que el mensaje nombra: restaurarla. Para eso necesita
 * saber a quién —el nombre que tenía— sin otra consulta.
 */
export class DeletedUserConflictError extends AppError {
  readonly deletedName: string | null;
  readonly deletedAt: Date;

  constructor(email: string, name: string | null, deletedAt: Date) {
    super(
      "CONFLICT",
      `The email ${email} belongs to ${name ?? "a person"} who ` +
        `was deleted, which is why it is not in the list. The email stays ` +
        `reserved so their history is not split in two: restore them instead ` +
        `of creating them again.`,
      409
    );
    this.name = "DeletedUserConflictError";
    this.deletedName = name;
    this.deletedAt = deletedAt;
  }
}

export interface InviteUserInput {
  email: string;
  name?: string | null;
  role: GlobalRole;
  /**
   * Squad al que pertenece: la **única** declaración de pertenencia. De acá
   * salen los responsables que ofrece cada tablero, el reparto de capacidad y
   * —derivando sus tribus— todo lo que la persona puede ver.
   */
  squadId?: string | null;
  /** Proyectos a los que se la suma. Sin rol: la membresía no habilita nada. */
  projects: string[];
}

/**
 * Pre-registra ("invita") a un usuario: crea la cuenta con su rol global y,
 * opcionalmente, sus membresías de proyecto. No envía email. Como el acceso es
 * abierto a todo el dominio vía Google, la persona podrá ingresar con su cuenta
 * y quedará vinculada a este registro (ver allowDangerousEmailAccountLinking),
 * heredando el rol y los proyectos ya asignados.
 *
 * Nace con `isPlaceholder` puesto, igual que quien entra por el importador de
 * ADO, porque es exactamente lo mismo: una persona representable y asignable
 * que todavía no reclamó su cuenta. Antes nacía sin la marca, y esa es la única
 * diferencia que había entre los dos caminos de alta. Alcanzaba para que el
 * control que dice "nunca inició sesión: no se puede emitir una credencial" no
 * se aplicara nunca acá, así que la app emitía —y aceptaba— credenciales MCP a
 * nombre de identidades que nadie había probado que existen. La marca la apaga
 * el primer ingreso real (`src/lib/auth/claim-placeholder.ts`), que es lo que
 * la vuelve cierta en los dos caminos en lugar de en ninguno.
 */
export async function createInvitedUser(
  input: InviteUserInput,
  actorId: string | null
) {
  const email = input.email.trim().toLowerCase();
  if (!email.endsWith(`@${ALLOWED_DOMAIN}`)) {
    throw new ValidationError(
      `The email must belong to the @${ALLOWED_DOMAIN}.`
    );
  }

  /*
    `findUnique` no filtra el borrado lógico —es a propósito, ver la extensión
    en src/lib/prisma.ts—, así que acá también aparece una persona dada de baja.
    Hay que distinguirla: mandar a "la lista de usuarios" a quien no la va a
    encontrar ahí es el callejón sin salida que este trabajo vino a cerrar.

    El correo es la única identidad que **no** se libera al eliminar, porque
    Auth.js resuelve la sesión por correo y dos filas vigentes no dan respuesta.
    Por eso la persona eliminada no se crea de nuevo: se restaura, y el error
    lleva lo que la interfaz necesita para ofrecerlo (`restoreUser`).
  */
  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true, name: true, deletedAt: true },
  });
  if (existing?.deletedAt) {
    throw new DeletedUserConflictError(email, existing.name, existing.deletedAt);
  }
  if (existing) {
    throw new AppError(
      "CONFLICT",
      "A user with that email already exists. Manage them from the user list or the project.",
      409
    );
  }

  const uniqueProjects = await validateProjects(input.projects);

  const user = await prisma.user.create({
    data: {
      email,
      name: input.name?.trim() || null,
      role: input.role,
      squadId: await normalizeSquadId(input.squadId),
      isActive: true,
      isPlaceholder: true,
      memberships: uniqueProjects.length
        ? {
            create: uniqueProjects.map((projectId) => ({ projectId })),
          }
        : undefined,
    },
    select: { id: true, email: true },
  });

  await logActivity({
    actorId,
    action: "CREATE",
    entityType: "User",
    entityId: user.id,
    field: "invited",
    newValue: email,
  });

  return user;
}

/**
 * Restaura a una persona eliminada con los datos del alta.
 *
 * Es la salida del callejón que deja `DeletedUserConflictError`: quien invita
 * ya escribió nombre, rol, squad y proyectos, y restaurar aplica eso mismo, como
 * haría el alta, y la deja activa. Restaurarla tal como estaba —inactiva y con
 * el nombre viejo— eran cuatro pasos más para llegar a lo mismo.
 *
 * Se la busca por correo, que es la identidad que el formulario ya trae, y no
 * por un id que mande la interfaz. Lo que no viene en el formulario no se toca:
 * sin nombre conserva el que tenía, y `isPlaceholder` sigue diciendo si alguna
 * vez ingresó. Tampoco vuelve el trabajo que se reasignó en la baja, por lo
 * mismo que `reactivateUser`.
 */
export async function restoreUser(input: InviteUserInput, actorId: string | null) {
  const email = input.email.trim().toLowerCase();
  const before = await prisma.user.findUnique({
    where: { email },
    select: { id: true, name: true, role: true, squadId: true, deletedAt: true },
  });
  if (!before?.deletedAt) {
    throw new NotFoundError("There is no deleted person with that email.");
  }

  const name = input.name?.trim() || before.name;
  const squadId = await normalizeSquadId(input.squadId);
  const projects = await validateProjects(input.projects);

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: before.id },
      data: { deletedAt: null, isActive: true, name, role: input.role, squadId },
    });
    if (projects.length > 0) {
      await tx.projectMember.createMany({
        data: projects.map((projectId) => ({ projectId, userId: before.id })),
        skipDuplicates: true,
      });
    }
  });

  /*
    Un renglón por la restauración, con el nombre de antes y el de ahora: si la
    fila cambia de nombre, todo lo que hizo antes pasa a mostrarse con el nuevo,
    y el historial tiene que poder decir cuándo y quién lo decidió. El rol y el
    squad llevan su propio renglón, igual que si se cambiaran desde la lista.
  */
  await logActivity({
    actorId,
    action: "RESTORE",
    entityType: "User",
    entityId: before.id,
    field: "deletedAt",
    oldValue: before.name ?? email,
    newValue: name ?? email,
  });
  if (before.role !== input.role) {
    await logActivity({
      actorId,
      action: "UPDATE",
      entityType: "User",
      entityId: before.id,
      field: "role",
      oldValue: before.role,
      newValue: input.role,
    });
  }
  if (before.squadId !== squadId) {
    await logActivity({
      actorId,
      action: "UPDATE",
      entityType: "User",
      entityId: before.id,
      field: "squadId",
      oldValue: before.squadId,
      newValue: squadId,
    });
  }

  return { id: before.id, email };
}

/** Largo máximo del nombre de una persona. */
const NAME_MAX = 120;

/**
 * Corrige el nombre de una persona sin recrearla.
 *
 * El nombre se corrige, no se borra: vacío se rechaza, porque una persona sin
 * nombre se muestra por su correo y eso no es lo que nadie quiso decir. No se
 * bloquea el propio, a diferencia del rol: el nombre no habilita nada.
 */
export async function setUserName(
  id: string,
  rawName: string,
  actorId: string | null
) {
  const name = rawName.trim().slice(0, NAME_MAX);
  if (!name) throw new ValidationError("The name cannot be empty.");

  const before = await prisma.user.findFirst({
    where: { id },
    select: { name: true },
  });
  if (!before) throw new NotFoundError("The user does not exist.");
  if (before.name === name) return;

  await prisma.user.update({ where: { id }, data: { name } });
  await logActivity({
    actorId,
    action: "UPDATE",
    entityType: "User",
    entityId: id,
    field: "name",
    oldValue: before.name,
    newValue: name,
  });
}

export async function setUserRole(
  id: string,
  role: GlobalRole,
  actorId: string | null
) {
  const before = await prisma.user.findUnique({
    where: { id },
    select: { role: true, email: true },
  });
  if (!before) throw new NotFoundError("The user does not exist.");
  if (before.role === role) return;

  await prisma.user.update({ where: { id }, data: { role } });
  await logActivity({
    actorId,
    action: "UPDATE",
    entityType: "User",
    entityId: id,
    field: "role",
    oldValue: before.role,
    newValue: role,
  });
}

/**
 * Cambia el squad de una persona. `null` la deja sin squad, que es un estado
 * legítimo —alguien recién ingresado, alguien que no está en ninguno— y no un
 * error: el selector de responsable tiene su propio camino para eso.
 *
 * Cambia también lo que ve: su alcance se deriva de las tribus de este squad.
 * Por eso quedarse sin squad no es neutro —deja de ver trabajo— y la interfaz lo
 * dice en vez de mostrar pantallas vacías.
 */
export async function setUserSquad(
  id: string,
  squadId: string | null,
  actorId: string | null
) {
  const before = await prisma.user.findUnique({
    where: { id },
    select: { squadId: true },
  });
  if (!before) throw new NotFoundError("The user does not exist.");

  const next = await normalizeSquadId(squadId);
  if (before.squadId === next) return;

  await prisma.user.update({ where: { id }, data: { squadId: next } });
  await logActivity({
    actorId,
    action: "UPDATE",
    entityType: "User",
    entityId: id,
    field: "squadId",
    oldValue: before.squadId,
    newValue: next,
  });
}

/**
 * Vuelve a activar a alguien que había sido dado de baja.
 *
 * Es la mitad barata del par: no devuelve nada de lo que se reasignó al darla
 * de baja. La persona vuelve con las manos vacías y se le asigna trabajo como a
 * cualquiera, que es lo contrario de resucitar un estado que ya no existe.
 *
 * Está separada de `deactivateUser` a propósito. Eran un solo `setUserActive`
 * con un booleano, y esconder detrás de ese booleano dos operaciones que no se
 * parecen —una escribe una columna, la otra mueve el trabajo de una persona—
 * era invitar a que la cara cara se llamara sin querer.
 */
export async function reactivateUser(id: string, actorId: string | null) {
  const before = await prisma.user.findUnique({
    where: { id },
    select: { isActive: true },
  });
  if (!before) throw new NotFoundError("The user does not exist.");
  if (before.isActive) return;

  await prisma.user.update({ where: { id }, data: { isActive: true } });
  await logActivity({
    actorId,
    action: "UPDATE",
    entityType: "User",
    entityId: id,
    field: "isActive",
    oldValue: "false",
    newValue: "true",
  });
}

// ---------------------------------------------------------------------------
// Baja de una persona
// ---------------------------------------------------------------------------

/**
 * Qué hacer con cada cosa que quedaría sin dueño.
 *
 * La clave es `${kind}:${id}` y no el id solo: los identificadores son únicos
 * dentro de su tabla, no entre tablas, y sin el prefijo un plan podría aplicarle
 * a un proyecto lo que se decidió para un KPI.
 *
 * El valor es a quién se le pasa, o `null` para dejarlo sin responsable. Que
 * `null` sea una respuesta y no la ausencia de una es el punto: no tener dueño
 * declarado es distinto de tener uno que ya no está.
 */
export interface OffboardingPlan {
  fingerprint: string;
  reassign: Record<string, string | null>;
}

/**
 * El inventario cambió entre que se mostró y se confirmó. Se distingue del
 * resto de los errores porque la interfaz no tiene que mostrar un mensaje y
 * listo: tiene que volver a preguntar con el inventario nuevo.
 */
export class StaleInventoryError extends AppError {
  constructor() {
    super(
      "CONFLICT",
      "This person's work changed while you were reviewing. Look at it again before confirming.",
      409
    );
    this.name = "StaleInventoryError";
  }
}

/** Reparte las claves del plan por tabla, quedándose con el id. */
function planFor(
  plan: OffboardingPlan,
  kind: OrphanKind
): { id: string; to: string | null }[] {
  const prefix = `${kind}:`;
  return Object.entries(plan.reassign)
    .filter(([key]) => key.startsWith(prefix))
    .map(([key, to]) => ({ id: key.slice(prefix.length), to }));
}

/**
 * Da de baja a una persona y resuelve, en el mismo acto, el trabajo vigente que
 * tenía a su nombre.
 *
 * Todo va en una transacción. Reasignar catorce cosas y fallar en la quince
 * dejaría a la persona activa con la mitad del trabajo movido, que es peor que
 * no haber empezado: nadie sabría dónde quedó.
 *
 * Lo que **no** se toca son los comentarios, la bitácora y el historial. El
 * trabajo cambia de manos; quién lo hizo, no.
 */
export async function deactivateUser(
  id: string,
  plan: OffboardingPlan,
  actorId: string | null
) {
  const before = await prisma.user.findUnique({
    where: { id },
    select: { isActive: true, name: true, email: true },
  });
  if (!before) throw new NotFoundError("The user does not exist.");
  if (!before.isActive) return;

  /*
    A quién se le puede pasar el trabajo: alguien activo que no sea la persona
    que se está dando de baja. Se valida contra la base y no contra lo que mandó
    el formulario, que es una entrada como cualquier otra.
  */
  const destinos = [
    ...new Set(Object.values(plan.reassign).filter((v): v is string => !!v)),
  ];
  if (destinos.length > 0) {
    if (destinos.includes(id)) {
      throw new ValidationError(
        "Work cannot be reassigned to the same person being deactivated."
      );
    }
    const validos = await prisma.user.count({
      where: { id: { in: destinos }, isActive: true },
    });
    if (validos !== destinos.length) {
      throw new ValidationError(
        "One of the chosen people is no longer active."
      );
    }
  }

  const movidos = Object.keys(plan.reassign).length;

  await prisma.$transaction(async (tx) => {
    if ((await orphanWorkFingerprint(id, tx)) !== plan.fingerprint) {
      throw new StaleInventoryError();
    }

    // Lo que tiene dueño en una columna se reasigna con un update parejo.
    for (const { id: pid, to } of planFor(plan, "project")) {
      await tx.project.update({ where: { id: pid }, data: { ownerId: to } });
    }
    for (const { id: rid, to } of planFor(plan, "roadmap")) {
      await tx.roadmap.update({ where: { id: rid }, data: { ownerId: to } });
    }
    for (const { id: bid, to } of planFor(plan, "blocker")) {
      await tx.blocker.update({ where: { id: bid }, data: { ownerId: to } });
    }
    for (const { id: kid, to } of planFor(plan, "kpi")) {
      await tx.kpi.update({ where: { id: kid }, data: { ownerId: to } });
    }

    /*
      Las tareas no guardan al responsable en una columna sino en una fila de
      `TaskAssignee`, así que reasignar es mover la fila. `isOwner` viaja con
      ella: si la persona era la responsable, quien la reemplaza también lo es.

      El destino puede estar ya asignado a la misma tarea —el par (tarea,
      persona) es único—, y en ese caso no se agrega una fila sino que se le
      suma la responsabilidad a la que ya tenía.
    */
    for (const { id: tid, to } of planFor(plan, "task")) {
      const actual = await tx.taskAssignee.findUnique({
        where: { taskId_userId: { taskId: tid, userId: id } },
        select: { isOwner: true },
      });
      if (!actual) continue;
      await tx.taskAssignee.delete({
        where: { taskId_userId: { taskId: tid, userId: id } },
      });
      if (!to) continue;
      const existente = await tx.taskAssignee.findUnique({
        where: { taskId_userId: { taskId: tid, userId: to } },
        select: { isOwner: true },
      });
      if (existente) {
        if (actual.isOwner && !existente.isOwner) {
          await tx.taskAssignee.update({
            where: { taskId_userId: { taskId: tid, userId: to } },
            data: { isOwner: true },
          });
        }
      } else {
        await tx.taskAssignee.create({
          data: { taskId: tid, userId: to, isOwner: actual.isOwner },
        });
      }
    }

    /*
      Lo que se resuelve sin preguntar. Preguntar acá sería pedir que alguien
      confirme lo obvio, y una pregunta que siempre se contesta igual entrena a
      no leerla.
    */
    await tx.mcpCredential.deleteMany({ where: { userId: id } });
    await tx.sprintCapacity.deleteMany({
      // Los sprints cerrados no se tocan: son el registro de lo que pasó.
      where: { userId: id, sprint: { endDate: { gte: new Date() } } },
    });
    await tx.projectMember.deleteMany({ where: { userId: id } });

    await tx.user.update({ where: { id }, data: { isActive: false } });
  });

  /*
    Un solo renglón y no uno por cosa movida. La pregunta que el historial tiene
    que poder contestar es "¿qué pasó cuando se fue fulano?", y ésa se contesta
    con un renglón; quince reasignaciones sueltas la esconden.
  */
  await logActivity({
    actorId,
    action: "UPDATE",
    entityType: "User",
    entityId: id,
    field: "baja",
    oldValue: before.name ?? before.email,
    newValue: String(movidos),
  });
}

/**
 * Borra a una persona del padrón, sin borrar su rastro.
 *
 * Desactivar y borrar responden a cosas distintas. Se desactiva a quien dejó de
 * trabajar acá pero sigue siendo parte de la historia reciente y puede volver —
 * y volver es restaurarla, no crearla de nuevo. Se borra lo que no tiene por qué
 * seguir en la lista: un alta equivocada, alguien que nunca usó el sistema, una
 * baja de hace dos años.
 *
 * Lo que se borra es su presencia en el padrón, no su rastro. Sus comentarios,
 * su bitácora y su auditoría siguen siendo suyos: el historial resuelve el
 * nombre por la relación y no por si la persona está activa.
 *
 * Y el correo sigue reservado, porque el único de `User.email` no es parcial.
 * Es deliberado: liberarlo permitiría que un alta nueva con el mismo correo
 * conviva con la anterior, y entonces el historial de quién hizo qué quedaría
 * partido en dos personas que son la misma.
 */
export async function deleteUser(id: string, actorId: string | null) {
  const before = await prisma.user.findFirst({
    where: { id, deletedAt: null },
    select: { name: true, email: true },
  });
  if (!before) throw new NotFoundError("The user does not exist.");

  await prisma.user.update({ where: { id }, data: { deletedAt: new Date() } });

  await logActivity({
    actorId,
    action: "DELETE",
    entityType: "User",
    entityId: id,
    field: "deletedAt",
    oldValue: before.name ?? before.email,
    newValue: null,
  });
}
