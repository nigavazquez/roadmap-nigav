"use server";

import { revalidatePath } from "next/cache";
import { authorize } from "@/lib/rbac/session";
import { toClientError } from "@/lib/errors";
import type { ActionState } from "@/lib/action-state";
import { phaseFormSchema, formDataToObject } from "./schema";
import { getPhaseContext } from "./queries";
import * as service from "./service";

function handleError(error: unknown): ActionState {
  return { ok: false, message: toClientError(error).message };
}

export async function createPhaseAction(
  projectId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("phase:manage", { projectId });
    const parsed = phaseFormSchema.safeParse(formDataToObject(formData));
    if (!parsed.success) {
      return {
        ok: false,
        message: "Check the fields.",
        errors: parsed.error.flatten().fieldErrors,
      };
    }
    await service.createPhase(projectId, parsed.data, user.id);
    revalidatePath(`/projects/${projectId}`);
    return { ok: true, message: "Phase created." };
  } catch (error) {
    return handleError(error);
  }
}

export async function updatePhaseAction(
  id: string,
  projectId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("phase:manage", { projectId });
    const parsed = phaseFormSchema.safeParse(formDataToObject(formData));
    if (!parsed.success) {
      return {
        ok: false,
        message: "Check the fields.",
        errors: parsed.error.flatten().fieldErrors,
      };
    }
    await service.updatePhase(id, parsed.data, user.id);

    /*
      El proyecto viaja aparte del esquema del formulario porque no es un campo
      de la fase: es a dónde se la lleva. Sólo se mueve si cambió, y el permiso
      se pide también sobre el destino —sacar trabajo de un proyecto y meterlo
      en otro son dos cambios—.
    */
    const destino = String(formData.get("targetProjectId") ?? "");
    let mensaje = "Phase updated.";
    if (destino && destino !== projectId) {
      await authorize("phase:manage", { projectId: destino });
      const res = await service.movePhaseToProject(id, destino, user.id);
      revalidatePath(`/projects/${destino}`);
      mensaje =
        res.movedTasks > 0
          ? `Phase moved to ${res.target}, with ${res.movedTasks} task${
              res.movedTasks === 1 ? "" : "s"
            }.`
          : `Phase moved to ${res.target}.`;
    }

    revalidatePath(`/projects/${projectId}`);
    return { ok: true, message: mensaje };
  } catch (error) {
    return handleError(error);
  }
}

export async function deletePhaseAction(
  id: string,
  projectId: string,
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("phase:manage", { projectId });
    await service.deletePhase(id, user.id);
    revalidatePath(`/projects/${projectId}`);
    return { ok: true, message: "Phase deleted." };
  } catch (error) {
    return handleError(error);
  }
}

export async function movePhaseAction(
  id: string,
  direction: "up" | "down"
): Promise<ActionState> {
  try {
    const ctx = await getPhaseContext(id);
    if (!ctx) return { ok: false, message: "The phase does not exist." };
    await authorize("phase:manage", { projectId: ctx.projectId });
    await service.movePhase(id, direction);
    revalidatePath(`/projects/${ctx.projectId}`);
    return { ok: true };
  } catch (error) {
    return handleError(error);
  }
}
