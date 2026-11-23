"use server";

import { revalidatePath } from "next/cache";
import { authorize } from "@/lib/rbac/session";
import { toClientError } from "@/lib/errors";
import type { ActionState } from "@/lib/action-state";
import { blockerFormSchema, formDataToObject } from "./schema";
import * as service from "./service";

function handleError(error: unknown): ActionState {
  return { ok: false, message: toClientError(error).message };
}

function revalidate(projectId?: string) {
  revalidatePath("/blockers");
  revalidatePath("/dashboard");
  if (projectId) revalidatePath(`/projects/${projectId}`);
}

export async function createBlockerAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const projectId = String(formData.get("projectId") ?? "");
    if (!projectId) return { ok: false, message: "Project is missing." };
    const user = await authorize("blocker:manage", { projectId });
    const parsed = blockerFormSchema.safeParse(formDataToObject(formData));
    if (!parsed.success) {
      return {
        ok: false,
        message: "Check the highlighted fields.",
        errors: parsed.error.flatten().fieldErrors,
      };
    }
    await service.createBlocker(parsed.data, user.id);
    revalidate(projectId);
    return { ok: true, message: "Blocker recorded." };
  } catch (error) {
    return handleError(error);
  }
}

export async function updateBlockerAction(
  id: string,
  projectId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("blocker:manage", { projectId });
    const parsed = blockerFormSchema.safeParse(formDataToObject(formData));
    if (!parsed.success) {
      return {
        ok: false,
        message: "Check the highlighted fields.",
        errors: parsed.error.flatten().fieldErrors,
      };
    }
    await service.updateBlocker(id, parsed.data, user.id);
    revalidate(projectId);
    return { ok: true, message: "Changes saved." };
  } catch (error) {
    return handleError(error);
  }
}

export async function deleteBlockerAction(
  id: string,
  projectId: string,
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("blocker:manage", { projectId });
    await service.deleteBlocker(id, user.id);
    revalidate(projectId);
    return { ok: true, message: "Blocker deleted." };
  } catch (error) {
    return handleError(error);
  }
}
