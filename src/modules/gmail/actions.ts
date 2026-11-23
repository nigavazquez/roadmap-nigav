"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/rbac/session";
import { toClientError } from "@/lib/errors";
import type { ActionState } from "@/lib/action-state";
import * as service from "./service";

/* Cada persona maneja sólo su propia conexión, como en Chat. */

export async function disconnectGmailAction(
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  try {
    const user = await requireUser();
    await service.disconnect(user.id);
    revalidatePath("/settings");
    return { ok: true, message: "Gmail disconnected. Roadmap IT no longer keeps any access." };
  } catch (error) {
    return { ok: false, message: toClientError(error).message };
  }
}
