"use server";

import { revalidatePath } from "next/cache";
import type { TaskStatus } from "@prisma/client";
import { assertCan, authorize, requireUser } from "@/lib/rbac/session";
import { getActiveSquad } from "@/lib/squad-context";
import { toClientError } from "@/lib/errors";
import type { ActionState } from "@/lib/action-state";
import { TASK_STATUS_LABELS } from "@/config/enums";
import { taskFormSchema, formDataToObject } from "./schema";
import { getTaskDetail, getTaskContext } from "./queries";
import * as service from "./service";
import { toTaskFormValues } from "./form-values";
import type { TaskDetail } from "./detail";
import { getTaskCollab } from "./collab";
import { setTaskTags } from "@/modules/tags/service";
import type { TaskFormValues } from "./form-values";

function handleError(error: unknown): ActionState {
  return { ok: false, message: toClientError(error).message };
}

function revalidateTask(projectId: string) {
  revalidatePath(`/projects/${projectId}`);
  revalidatePath("/projects");
  revalidatePath("/tasks");
  revalidatePath("/kanban");
  revalidatePath("/dashboard");
}

function readCollaborators(formData: FormData): string[] {
  return formData
    .getAll("collaborators")
    .map((v) => String(v))
    .filter(Boolean);
}

export async function createTaskAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const projectId = String(formData.get("projectId") ?? "");
    if (!projectId) return { ok: false, message: "Project is missing." };
    const user = await authorize("task:create", { projectId });

    const parsed = taskFormSchema.safeParse(formDataToObject(formData));
    if (!parsed.success) {
      return {
        ok: false,
        message: "Check the highlighted fields.",
        errors: parsed.error.flatten().fieldErrors,
      };
    }
    await service.createTask(parsed.data, readCollaborators(formData), user.id);
    revalidateTask(projectId);
    return { ok: true, message: "Task created." };
  } catch (error) {
    return handleError(error);
  }
}

export async function updateTaskAction(
  id: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const ctx = await getTaskContext(id);
    if (!ctx) return { ok: false, message: "The task does not exist." };
    const user = await requireUser();
    await assertCan(user, "task:update", { projectId: ctx.projectId });

    const parsed = taskFormSchema.safeParse(formDataToObject(formData));
    if (!parsed.success) {
      return {
        ok: false,
        message: "Check the highlighted fields.",
        errors: parsed.error.flatten().fieldErrors,
      };
    }
    await service.updateTask(
      id,
      parsed.data,
      readCollaborators(formData),
      user.id
    );
    revalidateTask(ctx.projectId);
    return { ok: true, message: "Changes saved." };
  } catch (error) {
    return handleError(error);
  }
}

export async function setTaskStatusAction(
  id: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const ctx = await getTaskContext(id);
    if (!ctx) return { ok: false, message: "The task does not exist." };
    const status = String(formData.get("status") ?? "") as TaskStatus;
    if (!(status in TASK_STATUS_LABELS)) {
      return { ok: false, message: "Invalid status." };
    }
    const user = await requireUser();
    await assertCan(user, "task:status:change", { projectId: ctx.projectId });
    await service.setTaskStatus(id, status, user.id);
    revalidateTask(ctx.projectId);
    return { ok: true, message: "Status updated." };
  } catch (error) {
    return handleError(error);
  }
}

/** Mueve una tarea a otro estado (usado por el tablero Kanban, drag & drop). */
export async function moveTaskAction(
  id: string,
  status: string
): Promise<ActionState> {
  try {
    const ctx = await getTaskContext(id);
    if (!ctx) return { ok: false, message: "The task does not exist." };
    if (!(status in TASK_STATUS_LABELS)) {
      return { ok: false, message: "Invalid status." };
    }
    const user = await requireUser();
    await assertCan(user, "task:status:change", { projectId: ctx.projectId });
    await service.setTaskStatus(id, status as TaskStatus, user.id);
    // Si la tarea sale de BLOQUEADO, sus bloqueos abiertos dejan de aplicar.
    if (status !== "BLOCKED") {
      await service.resolveTaskBlockers(id, user.id);
    }
    revalidateTask(ctx.projectId);
    return { ok: true };
  } catch (error) {
    return handleError(error);
  }
}

/**
 * Mueve una tarea a BLOQUEADO dejando registrado qué la bloquea.
 *
 * Van juntos a propósito: una tarea bloqueada sin motivo no le sirve a nadie,
 * y separarlo en dos pasos deja la puerta abierta a que el motivo nunca se
 * cargue. Se reusa la entidad `Blocker` que ya existe, así que el bloqueo
 * también aparece en /blockers y en el resumen ejecutivo.
 */
export async function blockTaskAction(
  id: string,
  input: { description: string; ownerId?: string; expectedResolutionAt?: string }
): Promise<ActionState> {
  try {
    const ctx = await getTaskContext(id);
    if (!ctx) return { ok: false, message: "The task does not exist." };

    const description = input.description.trim();
    if (!description) {
      return { ok: false, message: "Say what is blocking the task." };
    }

    const user = await requireUser();
    await assertCan(user, "task:status:change", { projectId: ctx.projectId });

    await service.blockTask(
      id,
      {
        projectId: ctx.projectId,
        description,
        ownerId: input.ownerId || null,
        expectedResolutionAt: input.expectedResolutionAt || null,
      },
      user.id
    );
    revalidateTask(ctx.projectId);
    revalidatePath("/blockers");
    return { ok: true, message: "Task blocked." };
  } catch (error) {
    return handleError(error);
  }
}

/**
 * Marca o desmarca un criterio de aceptación.
 *
 * El estado se guarda dentro del propio texto con la sintaxis estándar de
 * Markdown (`- [x]`), así que no hace falta una tabla aparte y el criterio se
 * sigue pudiendo editar a mano desde el formulario de la tarea.
 */
export async function toggleAcceptanceCriterionAction(
  id: string,
  index: number,
  checked: boolean
): Promise<ActionState & { text?: string }> {
  try {
    const ctx = await getTaskContext(id);
    if (!ctx) return { ok: false, message: "The task does not exist." };

    const user = await requireUser();
    await assertCan(user, "task:update", { projectId: ctx.projectId });

    // Se devuelve el texto guardado: es la única forma de que la pantalla se
    // quede con el estado real y no con el que tenía antes de la escritura.
    const text = await service.setAcceptanceCriterion(id, index, checked, user.id);
    revalidateTask(ctx.projectId);
    return { ok: true, text };
  } catch (error) {
    return handleError(error);
  }
}

/**
 * Devuelve el detalle de una tarea para abrir el modal desde cualquier vista.
 *
 * Lectura: hace falta sesión y que la tarea esté dentro de la tribu, el mismo
 * límite que aplica el listado. Se resuelve al abrir y no se manda por
 * adelantado, porque el Gantt tiene cientos de filas y casi ninguna se abre.
 */
/** Igual que `assertCan`, pero devolviendo un booleano en vez de lanzar. */
async function canUpdateTask(
  user: Awaited<ReturnType<typeof requireUser>>,
  ctx: { projectId: string; assigneeUserIds: string[] }
): Promise<boolean> {
  try {
    await assertCan(user, "task:update", { projectId: ctx.projectId });
    return true;
  } catch {
    return false;
  }
}

async function buildTaskDetail(
  id: string,
  squadIds?: string[] | null
): Promise<TaskDetail | null> {
  const found = await getTaskDetail(id, squadIds);
  if (!found) return null;
  const user = await requireUser();
  return {
    id: found.task.id,
    values: toTaskFormValues(found.task),
    projectId: found.task.projectId,
    projectName: found.projectName,
    phaseName: found.phaseName,
    sprintName: found.sprintName,
    ownerName: found.ownerName,
    blockerReason: found.blockerReason,
    parentId: found.parentId,
    parentTitle: found.parentTitle,
    externalId: found.task.externalId,
    externalUrl: found.task.externalUrl,
    code: found.task.code,
    tags: found.tags,
    subtaskCount: found.subtaskCount,
    canEdit: await canUpdateTask(user, {
      projectId: found.task.projectId,
      assigneeUserIds: found.task.assignees.map((a) => a.userId),
    }),
    currentUserId: user.id,
    options: found.options,
    collab: await getTaskCollab(found.task.id),
  };
}

export async function getTaskDetailAction(id: string): Promise<
  | { ok: true; detail: TaskDetail }
  | { ok: false; message: string }
> {
  try {
    await requireUser();
    /*
      La ficha se abre por id desde el Gantt, el tablero y cualquier enlace
      pegado por ahí, así que acá se vuelve a mirar el límite de la tribu: es
      lo permitido (`allowedIds`) y no lo elegido en el selector, que sólo
      recorta listados. Fuera de alcance responde lo mismo que un id que no
      existe, para no confirmar que la tarea existe.
    */
    const { allowedIds } = await getActiveSquad();
    const detail = await buildTaskDetail(id, allowedIds);
    if (!detail) return { ok: false, message: "The task does not exist." };
    return { ok: true, detail };
  } catch (error) {
    return { ok: false, message: toClientError(error).message };
  }
}

/**
 * Guarda **un** campo de una tarea, para la edición en el lugar.
 *
 * El parche se aplica sobre los valores que están hoy en la base, no sobre los
 * que tenía la pantalla: si alguien más tocó la tarea mientras el panel estaba
 * abierto, cambiar la fecha fin no le pisa el título con una copia vieja. Es la
 * diferencia con mandar el formulario entero, que es lo que hacía la pantalla
 * de edición.
 *
 * Valida con el mismo `taskFormSchema` que el alta y pasa por el mismo
 * `service.updateTask`, así que las reglas del dominio —la fase obligatoria, el
 * responsable de las críticas, la derivación del sprint por fecha fin, la línea
 * base que se congela con el primer plan— valen igual acá.
 *
 * El **estado** no entra por acá: lo mueve `moveTaskAction`, que además sella
 * las fechas reales y resuelve los bloqueos. Mandarlo por este camino grabaría
 * el estado sin sellar el inicio real.
 */
export async function patchTaskAction(
  id: string,
  patch: Partial<TaskFormValues>
): Promise<
  | { ok: true; detail: TaskDetail }
  | { ok: false; message: string }
> {
  try {
    const ctx = await getTaskContext(id);
    if (!ctx) return { ok: false, message: "The task does not exist." };
    const user = await requireUser();
    await assertCan(user, "task:update", { projectId: ctx.projectId });

    const found = await getTaskDetail(id);
    if (!found) return { ok: false, message: "The task does not exist." };
    const current = toTaskFormValues(found.task);
    const next = { ...current, ...patch };

    const parsed = taskFormSchema.safeParse(next);
    if (!parsed.success) {
      const fieldErrors = parsed.error.flatten().fieldErrors;
      // Se prioriza el error del campo que se estaba tocando: si la tarea ya
      // arrastraba otro problema, decirlo acá confundiría más que ayudar.
      const touched = Object.keys(patch);
      const own = touched
        .map((k) => fieldErrors[k as keyof typeof fieldErrors]?.[0])
        .find(Boolean);
      return {
        ok: false,
        message:
          own ??
          Object.values(fieldErrors).flat().find(Boolean) ??
          "Check the value.",
      };
    }

    await service.updateTask(
      id,
      parsed.data,
      current.collaboratorIds,
      user.id
    );
    revalidateTask(ctx.projectId);

    const detail = await buildTaskDetail(id);
    if (!detail) return { ok: false, message: "The task does not exist." };
    return { ok: true, detail };
  } catch (error) {
    return { ok: false, message: toClientError(error).message };
  }
}

export async function deleteTaskAction(
  id: string,
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  try {
    const ctx = await getTaskContext(id);
    if (!ctx) return { ok: false, message: "The task does not exist." };
    const user = await authorize("task:delete", { projectId: ctx.projectId });
    await service.deleteTask(id, user.id);
    revalidateTask(ctx.projectId);
    return { ok: true, message: "Task deleted." };
  } catch (error) {
    return handleError(error);
  }
}

/**
 * Deja la tarea con exactamente estas etiquetas.
 *
 * No pasa por `patchTaskAction` porque las etiquetas no son un campo de la
 * tarea: viven en su propia tabla y su alta crea filas en el catálogo del
 * squad. Mandarlas por el formulario obligaría a que el esquema de la tarea
 * conociera el catálogo, que es justo lo que las dos tablas evitan.
 *
 * Devuelve el detalle completo, como el resto de la edición en el lugar: el
 * panel se queda con lo que contestó el servidor en vez de adivinar.
 */
export async function setTaskTagsAction(
  id: string,
  names: string[]
): Promise<
  | { ok: true; detail: TaskDetail }
  | { ok: false; message: string }
> {
  try {
    const ctx = await getTaskContext(id);
    if (!ctx) return { ok: false, message: "The task does not exist." };
    const user = await requireUser();
    await assertCan(user, "task:update", { projectId: ctx.projectId });

    await setTaskTags(id, names, user.id);
    revalidateTask(ctx.projectId);

    const detail = await buildTaskDetail(id);
    if (!detail) return { ok: false, message: "The task does not exist." };
    return { ok: true, detail };
  } catch (error) {
    return { ok: false, message: toClientError(error).message };
  }
}

/**
 * Crea una subtarea de `parentId` con sólo el título.
 *
 * Existe para el alta en línea de la solapa de relaciones. Alcanza el título
 * porque la subtarea se le ocurre a alguien mirando la tarea, y pedirle los doce
 * campos del formulario en ese momento es lo que hacía que no la creara: el
 * único camino era cerrar el panel, ir a la pantalla del proyecto y buscar la
 * fila en el árbol.
 *
 * Todo lo demás lo pone el dominio: la fase la hereda del padre, el estado nace
 * sin iniciar y las reglas del árbol —un solo nivel, ocho hermanas— las valida
 * `createTask` igual que en cualquier otra alta.
 *
 * Devuelve el detalle del **padre**, que es la tarea que quedó abierta.
 */
export async function createSubtaskAction(
  parentId: string,
  title: string
): Promise<
  | { ok: true; detail: TaskDetail }
  | { ok: false; message: string }
> {
  try {
    const ctx = await getTaskContext(parentId);
    if (!ctx) return { ok: false, message: "The task does not exist." };
    const user = await authorize("task:create", { projectId: ctx.projectId });

    const parsed = taskFormSchema.safeParse({
      projectId: ctx.projectId,
      parentId,
      title,
      status: "NOT_STARTED",
      priority: "MEDIUM",
    });
    if (!parsed.success) {
      const fieldErrors = parsed.error.flatten().fieldErrors;
      return {
        ok: false,
        message:
          fieldErrors.title?.[0] ??
          Object.values(fieldErrors).flat().find(Boolean) ??
          "Check the title.",
      };
    }

    await service.createTask(parsed.data, [], user.id);
    revalidateTask(ctx.projectId);

    const detail = await buildTaskDetail(parentId);
    if (!detail) return { ok: false, message: "The task does not exist." };
    return { ok: true, detail };
  } catch (error) {
    return { ok: false, message: toClientError(error).message };
  }
}
