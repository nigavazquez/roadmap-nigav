"use server";

import { revalidatePath } from "next/cache";
import { authorize } from "@/lib/rbac/session";
import { toClientError } from "@/lib/errors";
import type { ActionState } from "@/lib/action-state";
import * as service from "./service";

export async function generateSprintsAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const year = Number(formData.get("year"));
    if (!year) return { ok: false, message: "Pick the year." };

    // El calendario es del área, así que administrarlo es de configuración.
    const user = await authorize("settings:manage");
    const r = await service.generateSprints(year, user.id);

    revalidatePath("/settings");
    return {
      ok: true,
      message:
        r.created === 0
          ? `${year} was already complete: ${r.skipped} sprints, none new.`
          : `${r.created} sprints created${r.skipped ? `, ${r.skipped} already existed` : ""}. Anchored to ${r.anchoredTo}.`,
    };
  } catch (error) {
    return { ok: false, message: toClientError(error).message };
  }
}

export async function deleteSprintAction(
  id: string,
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("settings:manage");
    await service.deleteSprint(id, user.id);
    revalidatePath("/settings");
    return { ok: true, message: "Sprint deleted." };
  } catch (error) {
    return { ok: false, message: toClientError(error).message };
  }
}
