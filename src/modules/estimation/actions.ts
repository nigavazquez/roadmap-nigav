"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/action-state";
import { toClientError } from "@/lib/errors";
import { authorize } from "@/lib/rbac/session";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/audit";
import { factorFormSchema } from "./schema";

/**
 * Actualiza un factor de productividad. Se audita porque cambiar un factor
 * mueve todas las estimaciones sugeridas del tablero: conviene poder
 * reconstruir quién lo cambió y desde qué valor.
 */
export async function updateFactorAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("settings:manage");
    const parsed = factorFormSchema.safeParse({
      id: formData.get("id"),
      factor: formData.get("factor"),
      notes: formData.get("notes"),
    });
    if (!parsed.success) {
      return {
        ok: false,
        message: "Check the highlighted fields.",
        errors: parsed.error.flatten().fieldErrors,
      };
    }

    const before = await prisma.estimationFactor.findUnique({
      where: { id: parsed.data.id },
    });
    if (!before) return { ok: false, message: "The factor does not exist." };

    await prisma.estimationFactor.update({
      where: { id: parsed.data.id },
      data: { factor: parsed.data.factor, notes: parsed.data.notes ?? null },
    });

    await logActivity({
      actorId: user.id,
      action: "UPDATE",
      entityType: "EstimationFactor",
      entityId: parsed.data.id,
      field: "factor",
      oldValue: String(before.factor),
      newValue: String(parsed.data.factor),
    });

    revalidatePath("/settings");
    revalidatePath("/capacity");
    return { ok: true, message: "Factor updated." };
  } catch (error) {
    return { ok: false, message: toClientError(error).message };
  }
}
