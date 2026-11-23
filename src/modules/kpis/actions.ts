"use server";

import { revalidatePath } from "next/cache";
import { authorize } from "@/lib/rbac/session";
import { toClientError } from "@/lib/errors";
import type { ActionState } from "@/lib/action-state";
import { kpiFormSchema, formDataToObject } from "./schema";
import * as service from "./service";

function handleError(error: unknown): ActionState {
  return { ok: false, message: toClientError(error).message };
}

function revalidate(projectId?: string) {
  revalidatePath("/kpis");
  if (projectId) revalidatePath(`/projects/${projectId}`);
}

export async function createKpiAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const projectId = String(formData.get("projectId") ?? "");
    if (!projectId) return { ok: false, message: "Project is missing." };
    const user = await authorize("kpi:manage", { projectId });
    const parsed = kpiFormSchema.safeParse(formDataToObject(formData));
    if (!parsed.success) {
      return {
        ok: false,
        message: "Check the highlighted fields.",
        errors: parsed.error.flatten().fieldErrors,
      };
    }
    await service.createKpi(parsed.data, user.id);
    revalidate(projectId);
    return { ok: true, message: "Indicator created." };
  } catch (error) {
    return handleError(error);
  }
}

export async function updateKpiAction(
  id: string,
  projectId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("kpi:manage", { projectId });
    const parsed = kpiFormSchema.safeParse(formDataToObject(formData));
    if (!parsed.success) {
      return {
        ok: false,
        message: "Check the highlighted fields.",
        errors: parsed.error.flatten().fieldErrors,
      };
    }
    await service.updateKpi(id, parsed.data, user.id);
    revalidate(projectId);
    return { ok: true, message: "Changes saved." };
  } catch (error) {
    return handleError(error);
  }
}

export async function deleteKpiAction(
  id: string,
  projectId: string,
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("kpi:manage", { projectId });
    await service.deleteKpi(id, user.id);
    revalidate(projectId);
    return { ok: true, message: "Indicator deleted." };
  } catch (error) {
    return handleError(error);
  }
}
