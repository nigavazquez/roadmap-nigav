"use server";

import { revalidatePath } from "next/cache";
import type { GlobalRole } from "@prisma/client";
import { assertGlobalRole, requireUser } from "@/lib/rbac/session";
import { toClientError } from "@/lib/errors";
import type { ActionState } from "@/lib/action-state";
import { GLOBAL_ROLE_LABELS } from "@/config/enums";
import { listOrphanWorkFor, type OrphanWork } from "./queries";
import * as service from "./service";

function handleError(error: unknown): ActionState {
  return { ok: false, message: toClientError(error).message };
}

/**
 * Parsea el campo oculto `projects` (JSON) del formulario de invitación.
 *
 * Traía pares proyecto+rol. Ahora sólo identificadores: la membresía dice dónde
 * trabaja la persona, no qué puede hacer ahí.
 */
function parseProjects(raw: FormDataEntryValue | null): string[] {
  if (typeof raw !== "string" || !raw.trim()) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter((v): v is string => typeof v === "string" && Boolean(v));
}

/**
 * El estado del alta. Cuando el correo es de alguien eliminado trae a quién,
 * para que el diálogo ofrezca restaurarla en vez de sólo decir que se puede.
 */
export type InviteUserState = ActionState & {
  restorable?: { name: string | null; deletedAt: string };
};

/** Lee el formulario del alta, que es también el de la restauración. */
function readInviteForm(
  formData: FormData
): service.InviteUserInput | { error: string } {
  const email = String(formData.get("email") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const role = String(formData.get("role") ?? "DEVELOPER");
  if (!email) return { error: "Enter an email." };
  if (!(role in GLOBAL_ROLE_LABELS)) return { error: "Invalid global role." };

  let projects: string[];
  try {
    projects = parseProjects(formData.get("projects"));
  } catch {
    return { error: "Could not read the selected projects." };
  }

  return {
    email,
    name: name || null,
    role: role as GlobalRole,
    squadId: String(formData.get("squadId") ?? "") || null,
    projects,
  };
}

export async function inviteUserAction(
  _prev: InviteUserState,
  formData: FormData
): Promise<InviteUserState> {
  try {
    const admin = await requireUser();
    assertGlobalRole(admin, "ADMIN");

    const input = readInviteForm(formData);
    if ("error" in input) return { ok: false, message: input.error };

    await service.createInvitedUser(input, admin.id);
    revalidatePath("/admin/users");
    return {
      ok: true,
      message: "User created. They will be able to sign in with their Google account.",
    };
  } catch (error) {
    if (error instanceof service.DeletedUserConflictError) {
      return {
        ok: false,
        message: error.message,
        restorable: {
          name: error.deletedName,
          deletedAt: error.deletedAt.toISOString(),
        },
      };
    }
    return handleError(error);
  }
}

/**
 * Restaura a una persona eliminada con el mismo formulario del alta. Es del
 * ADMIN, igual que el alta y el borrado.
 */
export async function restoreUserAction(formData: FormData): Promise<ActionState> {
  try {
    const admin = await requireUser();
    assertGlobalRole(admin, "ADMIN");

    const input = readInviteForm(formData);
    if ("error" in input) return { ok: false, message: input.error };

    await service.restoreUser(input, admin.id);
    revalidatePath("/admin/users");
    return { ok: true, message: "User restored." };
  } catch (error) {
    return handleError(error);
  }
}

export async function setUserNameAction(
  id: string,
  name: string
): Promise<ActionState> {
  try {
    const user = await requireUser();
    assertGlobalRole(user, "ADMIN");
    await service.setUserName(id, name, user.id);
    revalidatePath("/admin/users");
    return { ok: true, message: "Name updated." };
  } catch (error) {
    return handleError(error);
  }
}

export async function setUserRoleAction(
  id: string,
  role: string
): Promise<ActionState> {
  try {
    const user = await requireUser();
    assertGlobalRole(user, "ADMIN");
    if (id === user.id) {
      return { ok: false, message: "You cannot change your own role." };
    }
    if (!(role in GLOBAL_ROLE_LABELS)) {
      return { ok: false, message: "Invalid role." };
    }
    await service.setUserRole(id, role as GlobalRole, user.id);
    revalidatePath("/admin/users");
    return { ok: true, message: "Role updated." };
  } catch (error) {
    return handleError(error);
  }
}

/**
 * A diferencia del rol y del estado, acá **no** se bloquea cambiarse el propio
 * squad: el rol y la baja son permisos —quitárselos uno mismo deja la instancia
 * sin quien la administre—, mientras que el squad no habilita ni quita nada.
 * Un admin que se mueve de equipo tiene que poder anotarlo.
 */
export async function setUserSquadAction(
  id: string,
  squadId: string | null
): Promise<ActionState> {
  try {
    const user = await requireUser();
    assertGlobalRole(user, "ADMIN");
    await service.setUserSquad(id, squadId, user.id);
    revalidatePath("/admin/users");
    return { ok: true, message: "Squad updated." };
  } catch (error) {
    return handleError(error);
  }
}

export async function reactivateUserAction(id: string): Promise<ActionState> {
  try {
    const user = await requireUser();
    assertGlobalRole(user, "ADMIN");
    await service.reactivateUser(id, user.id);
    revalidatePath("/admin/users");
    return { ok: true };
  } catch (error) {
    return handleError(error);
  }
}

/**
 * El inventario del trabajo que quedaría sin dueño, para armar el plan de baja.
 *
 * Es una lectura y podría vivir en la página, pero la baja se decide en un
 * diálogo que se abre después de que la página se renderizó: para cuando
 * alguien lo abre, lo que la página trajo puede tener horas. Se pide en el
 * momento y por eso es una acción.
 */
export async function getOffboardingWorkAction(
  id: string
): Promise<
  { ok: true; work: OrphanWork } | { ok: false; message: string }
> {
  try {
    const user = await requireUser();
    assertGlobalRole(user, "ADMIN");
    return { ok: true, work: await listOrphanWorkFor(id) };
  } catch (error) {
    return { ok: false, message: toClientError(error).message };
  }
}

/**
 * Da de baja a alguien aplicando el plan de reasignación.
 *
 * Cuando el inventario cambió mientras el diálogo estaba abierto no alcanza con
 * un mensaje: se devuelve el inventario nuevo para que la interfaz vuelva a
 * preguntar sobre lo que hay ahora, en vez de aplicar decisiones que se tomaron
 * mirando otra cosa.
 */
export async function deactivateUserAction(
  id: string,
  plan: service.OffboardingPlan
): Promise<
  | { ok: true }
  | { ok: false; stale: true; work: OrphanWork }
  | { ok: false; stale?: false; message: string }
> {
  try {
    const user = await requireUser();
    assertGlobalRole(user, "ADMIN");
    if (id === user.id) {
      return { ok: false, message: "You cannot deactivate your own account." };
    }
    await service.deactivateUser(id, plan, user.id);
    revalidatePath("/admin/users");
    return { ok: true };
  } catch (error) {
    if (error instanceof service.StaleInventoryError) {
      return { ok: false, stale: true, work: await listOrphanWorkFor(id) };
    }
    return { ok: false, message: toClientError(error).message };
  }
}

/**
 * Borra a una persona del padrón.
 *
 * Es del ADMIN, igual que el alta: el padrón es de la organización y no de una
 * tribu. Y nadie se borra a sí mismo, por lo mismo que nadie se da de baja solo:
 * quedaría una sesión viva sobre una identidad que ya no está en la lista.
 */
export async function deleteUserAction(
  id: string
): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    const user = await requireUser();
    assertGlobalRole(user, "ADMIN");
    if (id === user.id) {
      return { ok: false, message: "You cannot delete your own account." };
    }
    await service.deleteUser(id, user.id);
    revalidatePath("/admin/users");
    return { ok: true };
  } catch (error) {
    return { ok: false, message: toClientError(error).message };
  }
}
