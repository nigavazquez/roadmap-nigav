"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { authorize } from "@/lib/rbac/session";
import { toClientError } from "@/lib/errors";
import { roadmapFormSchema, formDataToObject } from "./schema";
import * as service from "./service";
import type { ActionState } from "@/lib/action-state";

const DUPLICATE_MESSAGE =
  "A roadmap already exists for that squad, year and quarter.";

function handleError(error: unknown): ActionState {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  ) {
    return { ok: false, message: DUPLICATE_MESSAGE };
  }
  return { ok: false, message: toClientError(error).message };
}

export async function createRoadmapAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const parsed = roadmapFormSchema.safeParse(formDataToObject(formData));
    if (!parsed.success) {
      return {
        ok: false,
        message: "Check the highlighted fields.",
        errors: parsed.error.flatten().fieldErrors,
      };
    }
    const user = await authorize("roadmap:create", {
      squadId: parsed.data.squadId,
    });
    await service.createRoadmap(parsed.data, user.id);
    revalidatePath("/roadmaps");
    return { ok: true, message: "Roadmap created." };
  } catch (error) {
    return handleError(error);
  }
}

export async function updateRoadmapAction(
  id: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("roadmap:update", { roadmapId: id });
    const parsed = roadmapFormSchema.safeParse(formDataToObject(formData));
    if (!parsed.success) {
      return {
        ok: false,
        message: "Check the highlighted fields.",
        errors: parsed.error.flatten().fieldErrors,
      };
    }
    await service.updateRoadmap(id, parsed.data, user.id);
    revalidatePath("/roadmaps");
    revalidatePath(`/roadmaps/${id}`);
    return { ok: true, message: "Changes saved." };
  } catch (error) {
    return handleError(error);
  }
}

export async function deleteRoadmapAction(
  id: string,
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("roadmap:delete", { roadmapId: id });
    await service.deleteRoadmap(id, user.id);
    revalidatePath("/roadmaps");
    return { ok: true, message: "Roadmap deleted." };
  } catch (error) {
    return handleError(error);
  }
}
