"use server";

import { revalidatePath } from "next/cache";
import { authorize } from "@/lib/rbac/session";
import { toClientError } from "@/lib/errors";
import type { ActionState } from "@/lib/action-state";
import {
  milestoneFormSchema,
  deliverableFormSchema,
  formDataToObject,
} from "./schema";
import { getMilestoneContext } from "./queries";
import * as service from "./service";

function handleError(error: unknown): ActionState {
  return { ok: false, message: toClientError(error).message };
}

function revalidate(projectId?: string) {
  revalidatePath("/milestones");
  revalidatePath("/dashboard");
  if (projectId) revalidatePath(`/projects/${projectId}`);
}

export async function createMilestoneAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const projectId = String(formData.get("projectId") ?? "");
    if (!projectId) return { ok: false, message: "Project is missing." };
    const user = await authorize("milestone:manage", { projectId });
    const parsed = milestoneFormSchema.safeParse(formDataToObject(formData));
    if (!parsed.success) {
      return {
        ok: false,
        message: "Check the highlighted fields.",
        errors: parsed.error.flatten().fieldErrors,
      };
    }
    await service.createMilestone(parsed.data, user.id);
    revalidate(projectId);
    return { ok: true, message: "Milestone created." };
  } catch (error) {
    return handleError(error);
  }
}

export async function updateMilestoneAction(
  id: string,
  projectId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("milestone:manage", { projectId });
    const parsed = milestoneFormSchema.safeParse(formDataToObject(formData));
    if (!parsed.success) {
      return {
        ok: false,
        message: "Check the highlighted fields.",
        errors: parsed.error.flatten().fieldErrors,
      };
    }
    await service.updateMilestone(id, parsed.data, user.id);
    revalidate(projectId);
    return { ok: true, message: "Changes saved." };
  } catch (error) {
    return handleError(error);
  }
}

export async function deleteMilestoneAction(
  id: string,
  projectId: string,
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("milestone:manage", { projectId });
    await service.deleteMilestone(id, user.id);
    revalidate(projectId);
    return { ok: true, message: "Milestone deleted." };
  } catch (error) {
    return handleError(error);
  }
}

// --- Entregables ----------------------------------------------------------

export async function addDeliverableAction(
  milestoneId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const ctx = await getMilestoneContext(milestoneId);
    if (!ctx) return { ok: false, message: "The milestone does not exist." };
    await authorize("milestone:manage", { projectId: ctx.projectId });
    const parsed = deliverableFormSchema.safeParse(formDataToObject(formData));
    if (!parsed.success) {
      return { ok: false, message: "Check the name and the URL." };
    }
    await service.addDeliverable(
      milestoneId,
      parsed.data.name,
      parsed.data.evidenceUrl ?? null
    );
    revalidate(ctx.projectId);
    return { ok: true, message: "Deliverable added." };
  } catch (error) {
    return handleError(error);
  }
}

export async function toggleDeliverableAction(
  deliverableId: string,
  milestoneId: string,
  isDone: boolean
): Promise<ActionState> {
  try {
    const ctx = await getMilestoneContext(milestoneId);
    if (!ctx) return { ok: false, message: "The milestone does not exist." };
    await authorize("milestone:manage", { projectId: ctx.projectId });
    await service.toggleDeliverable(deliverableId, isDone);
    revalidate(ctx.projectId);
    return { ok: true };
  } catch (error) {
    return handleError(error);
  }
}

export async function removeDeliverableAction(
  deliverableId: string,
  milestoneId: string,
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  try {
    const ctx = await getMilestoneContext(milestoneId);
    if (!ctx) return { ok: false, message: "The milestone does not exist." };
    await authorize("milestone:manage", { projectId: ctx.projectId });
    await service.removeDeliverable(deliverableId);
    revalidate(ctx.projectId);
    return { ok: true, message: "Deliverable deleted." };
  } catch (error) {
    return handleError(error);
  }
}
