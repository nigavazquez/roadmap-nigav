"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { authorize } from "@/lib/rbac/session";
import { toClientError } from "@/lib/errors";
import { squadFormSchema, parseSquadFormData } from "./schema";
import * as service from "./service";
import type { ActionState } from "@/lib/action-state";

const DUPLICATE_MESSAGE = "A squad with that name already exists.";

function handleError(error: unknown): ActionState {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  ) {
    return { ok: false, message: DUPLICATE_MESSAGE };
  }
  return { ok: false, message: toClientError(error).message };
}

export async function createSquadAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("squad:manage");
    const parsed = squadFormSchema.safeParse(parseSquadFormData(formData));
    if (!parsed.success) {
      return {
        ok: false,
        message: "Check the highlighted fields.",
        errors: parsed.error.flatten().fieldErrors,
      };
    }
    await service.createSquad(parsed.data, user.id);
    revalidatePath("/admin/squads");
    return { ok: true, message: "Squad created." };
  } catch (error) {
    return handleError(error);
  }
}

export async function updateSquadAction(
  id: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("squad:manage");
    const parsed = squadFormSchema.safeParse(parseSquadFormData(formData));
    if (!parsed.success) {
      return {
        ok: false,
        message: "Check the highlighted fields.",
        errors: parsed.error.flatten().fieldErrors,
      };
    }
    await service.updateSquad(id, parsed.data, user.id);
    revalidatePath("/admin/squads");
    return { ok: true, message: "Changes saved." };
  } catch (error) {
    return handleError(error);
  }
}

export async function deleteSquadAction(
  id: string,
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("squad:manage");
    await service.deleteSquad(id, user.id);
    revalidatePath("/admin/squads");
    return { ok: true, message: "Squad deleted." };
  } catch (error) {
    return handleError(error);
  }
}
