"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/rbac/session";
import { prisma } from "@/lib/prisma";
import { toClientError } from "@/lib/errors";
import type { ActionState } from "@/lib/action-state";

/** Usada como `action` de formulario: recibe FormData (ignorado) y no retorna valor. */
export async function markAllReadAction(_formData?: FormData): Promise<void> {
  const user = await requireUser();
  await prisma.notification.updateMany({
    where: { recipientId: user.id, isRead: false },
    data: { isRead: true },
  });
  revalidatePath("/notifications");
  revalidatePath("/dashboard");
}

export async function markReadAction(id: string): Promise<ActionState> {
  try {
    const user = await requireUser();
    await prisma.notification.updateMany({
      where: { id, recipientId: user.id },
      data: { isRead: true },
    });
    revalidatePath("/notifications");
    return { ok: true };
  } catch (error) {
    return { ok: false, message: toClientError(error).message };
  }
}
