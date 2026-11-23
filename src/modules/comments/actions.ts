"use server";

import { revalidatePath } from "next/cache";
import { authorize, requireUser } from "@/lib/rbac/session";
import { leads } from "@/lib/rbac/permissions";
import { AuthorizationError, toClientError } from "@/lib/errors";
import type { ActionState } from "@/lib/action-state";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { commentFormSchema, formDataToObject } from "./schema";
import { getCommentContext } from "./queries";
import * as service from "./service";

function handleError(error: unknown): ActionState {
  return { ok: false, message: toClientError(error).message };
}

/**
 * A quién puede mencionar quien escribe: su propio alcance.
 *
 * Sale del mismo resolver que todo lo demás, así que nadie puede avisarle a
 * alguien de trabajo que esa persona no puede ver — eso no le sirve y sí le
 * informa que existe.
 */
async function mentionScope(): Promise<string[] | null> {
  return (await getScope()).squadIds;
}

export async function createProjectCommentAction(
  projectId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("comment:create", { projectId });
    const parsed = commentFormSchema.safeParse(formDataToObject(formData));
    if (!parsed.success) {
      return { ok: false, message: "Write a comment." };
    }
    await service.createComment(
      { kind: "project", projectId },
      parsed.data,
      user.id,
      await mentionScope()
    );
    revalidatePath(`/projects/${projectId}`);
    return { ok: true };
  } catch (error) {
    return handleError(error);
  }
}

/**
 * Comenta una tarea.
 *
 * Autoriza sobre el **proyecto** de la tarea porque el permiso de comentar vive
 * ahí, y de paso `assertCan` aplica el techo de alcance: comentar una tarea de
 * otra tribu responde que no existe, igual que leerla.
 */
export async function createTaskCommentAction(
  taskId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const task = await prisma.task.findFirst({
      where: { id: taskId },
      select: { projectId: true },
    });
    if (!task) return { ok: false, message: "The task does not exist." };

    const user = await authorize("comment:create", { projectId: task.projectId });
    const parsed = commentFormSchema.safeParse(formDataToObject(formData));
    if (!parsed.success) {
      return { ok: false, message: "Write a comment." };
    }
    await service.createComment(
      { kind: "task", taskId },
      parsed.data,
      user.id,
      await mentionScope()
    );
    revalidatePath("/tasks");
    return { ok: true };
  } catch (error) {
    return handleError(error);
  }
}

export async function deleteCommentAction(
  id: string,
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  try {
    const user = await requireUser();
    const ctx = await getCommentContext(id);
    if (!ctx) return { ok: false, message: "The comment does not exist." };

    /*
      Modera quien escribió y quien conduce. Antes "quien conduce" era el LEAD
      del proyecto, que había que ir a buscar a la base; ahora lo dice el rol, y
      es la misma gente: los que eran LEAD son los Technical Lead de hoy.
    */
    const isAuthor = ctx.authorId === user.id;
    if (!isAuthor && !leads(user.role)) throw new AuthorizationError();

    await service.deleteComment(id, user.id);
    if (ctx.projectId) revalidatePath(`/projects/${ctx.projectId}`);
    return { ok: true };
  } catch (error) {
    return handleError(error);
  }
}
