"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/rbac/session";
import { toClientError } from "@/lib/errors";
import type { ActionState } from "@/lib/action-state";
import { adHocFormSchema, formDataToObject } from "./schema";
import * as service from "./service";

function handleError(error: unknown): ActionState {
  return { ok: false, message: toClientError(error).message };
}

function revalidate(projectId?: string | null) {
  revalidatePath("/requests");
  revalidatePath("/executive");
  revalidatePath("/dashboard");
  if (projectId) revalidatePath(`/projects/${projectId}`);
}

function parse(formData: FormData) {
  return adHocFormSchema.safeParse(formDataToObject(formData));
}

export async function createAdHocAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const user = await requireUser();
    const parsed = parse(formData);
    if (!parsed.success) {
      return {
        ok: false,
        message: "Check the highlighted fields.",
        errors: parsed.error.flatten().fieldErrors,
      };
    }
    await service.createAdHocRequest(parsed.data, user.id);
    revalidate(parsed.data.projectId);
    return { ok: true, message: "Request recorded." };
  } catch (error) {
    return handleError(error);
  }
}

export async function updateAdHocAction(
  id: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const user = await requireUser();
    const parsed = parse(formData);
    if (!parsed.success) {
      return {
        ok: false,
        message: "Check the highlighted fields.",
        errors: parsed.error.flatten().fieldErrors,
      };
    }
    await service.updateAdHocRequest(id, parsed.data, user.id);
    revalidate(parsed.data.projectId);
    return { ok: true, message: "Changes saved." };
  } catch (error) {
    return handleError(error);
  }
}

export async function deleteAdHocAction(
  id: string,
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  try {
    const user = await requireUser();
    await service.deleteAdHocRequest(id, user.id);
    revalidate();
    return { ok: true, message: "Request deleted." };
  } catch (error) {
    return handleError(error);
  }
}
