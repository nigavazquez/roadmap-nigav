"use server";

import { revalidatePath } from "next/cache";
import { authorize } from "@/lib/rbac/session";
import { toClientError } from "@/lib/errors";
import type { ActionState } from "@/lib/action-state";
import { attachmentFormSchema, formDataToObject } from "./schema";
import { getAttachmentContext } from "./queries";
import * as service from "./service";

function handleError(error: unknown): ActionState {
  return { ok: false, message: toClientError(error).message };
}

export async function addProjectAttachmentAction(
  projectId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("attachment:manage", { projectId });
    const parsed = attachmentFormSchema.safeParse(formDataToObject(formData));
    if (!parsed.success) {
      return {
        ok: false,
        message:
          parsed.error.flatten().fieldErrors.url?.[0] ?? "Invalid data.",
      };
    }
    await service.addProjectAttachment(projectId, parsed.data, user.id);
    revalidatePath(`/projects/${projectId}`);
    return { ok: true, message: "Attachment added." };
  } catch (error) {
    return handleError(error);
  }
}

export async function deleteAttachmentAction(
  id: string,
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  try {
    const ctx = await getAttachmentContext(id);
    if (!ctx?.projectId) return { ok: false, message: "Attachment not found." };
    const user = await authorize("attachment:manage", {
      projectId: ctx.projectId,
    });
    await service.deleteAttachment(id, user.id);
    revalidatePath(`/projects/${ctx.projectId}`);
    return { ok: true };
  } catch (error) {
    return handleError(error);
  }
}
