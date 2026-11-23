"use server";

import { revalidatePath } from "next/cache";
import { authorize } from "@/lib/rbac/session";
import { toClientError } from "@/lib/errors";
import type { ActionState } from "@/lib/action-state";
import { riskFormSchema, formDataToObject } from "./schema";
import * as service from "./service";

function handleError(error: unknown): ActionState {
  return { ok: false, message: toClientError(error).message };
}

function revalidate(projectId?: string) {
  revalidatePath("/risks");
  revalidatePath("/dashboard");
  if (projectId) revalidatePath(`/projects/${projectId}`);
}

export async function createRiskAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const projectId = String(formData.get("projectId") ?? "");
    if (!projectId) return { ok: false, message: "Project is missing." };
    const user = await authorize("risk:manage", { projectId });
    const parsed = riskFormSchema.safeParse(formDataToObject(formData));
    if (!parsed.success) {
      return {
        ok: false,
        message: "Check the highlighted fields.",
        errors: parsed.error.flatten().fieldErrors,
      };
    }
    await service.createRisk(parsed.data, user.id);
    revalidate(projectId);
    return { ok: true, message: "Risk recorded." };
  } catch (error) {
    return handleError(error);
  }
}

export async function updateRiskAction(
  id: string,
  projectId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("risk:manage", { projectId });
    const parsed = riskFormSchema.safeParse(formDataToObject(formData));
    if (!parsed.success) {
      return {
        ok: false,
        message: "Check the highlighted fields.",
        errors: parsed.error.flatten().fieldErrors,
      };
    }
    await service.updateRisk(id, parsed.data, user.id);
    revalidate(projectId);
    return { ok: true, message: "Changes saved." };
  } catch (error) {
    return handleError(error);
  }
}

export async function deleteRiskAction(
  id: string,
  projectId: string,
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("risk:manage", { projectId });
    await service.deleteRisk(id, user.id);
    revalidate(projectId);
    return { ok: true, message: "Risk deleted." };
  } catch (error) {
    return handleError(error);
  }
}
