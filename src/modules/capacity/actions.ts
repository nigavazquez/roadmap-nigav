"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/action-state";
import { toClientError } from "@/lib/errors";
import { authorize } from "@/lib/rbac/session";
import { getActiveSquad } from "@/lib/squad-context";
import { capacityFormSchema, formDataToObject } from "./schema";
import * as service from "./service";

function handleError(error: unknown): ActionState {
  return { ok: false, message: toClientError(error).message };
}

export async function setCapacityAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("capacity:manage");
    const parsed = capacityFormSchema.safeParse(formDataToObject(formData));
    if (!parsed.success) {
      return {
        ok: false,
        message: "Check the highlighted fields.",
        errors: parsed.error.flatten().fieldErrors,
      };
    }
    const active = await getActiveSquad();
    await service.setCapacity(parsed.data, user.id, active.scopeIds ?? null);
    revalidatePath("/capacity");
    return { ok: true, message: "Capacity updated." };
  } catch (error) {
    return handleError(error);
  }
}

export async function removeCapacityAction(
  id: string,
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("capacity:manage");
    await service.removeCapacity(id, user.id);
    revalidatePath("/capacity");
    return { ok: true, message: "Capacity removed." };
  } catch (error) {
    return handleError(error);
  }
}
