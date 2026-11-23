"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { authorize } from "@/lib/rbac/session";
import { toClientError } from "@/lib/errors";
import type { ActionState } from "@/lib/action-state";
import { projectFormSchema, formDataToObject } from "./schema";
import * as service from "./service";

function handleError(error: unknown): ActionState {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  ) {
    return { ok: false, message: "A project with those details already exists." };
  }
  return { ok: false, message: toClientError(error).message };
}

function revalidateProject(id?: string) {
  revalidatePath("/projects");
  revalidatePath("/roadmaps");
  if (id) revalidatePath(`/projects/${id}`);
}

export async function createProjectAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    await authorize("project:create");
    const parsed = projectFormSchema.safeParse(formDataToObject(formData));
    if (!parsed.success) {
      return {
        ok: false,
        message: "Check the highlighted fields.",
        errors: parsed.error.flatten().fieldErrors,
      };
    }
    // Otra vez, con el roadmap de destino, para que el techo de alcance lo
    // evalúe: sin él se podía crear un proyecto en un roadmap de otra tribu. El
    // MCP ya autorizaba así.
    const user = await authorize("project:create", {
      roadmapId: parsed.data.roadmapId,
    });
    const project = await service.createProject(parsed.data, user.id);
    revalidateProject(project.id);
    return { ok: true, message: "Project created." };
  } catch (error) {
    return handleError(error);
  }
}

export async function updateProjectAction(
  id: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("project:update", { projectId: id });
    const parsed = projectFormSchema.safeParse(formDataToObject(formData));
    if (!parsed.success) {
      return {
        ok: false,
        message: "Check the highlighted fields.",
        errors: parsed.error.flatten().fieldErrors,
      };
    }
    await service.updateProject(id, parsed.data, user.id, {
      bypassCriticalCheck: user.role === "ADMIN",
    });
    revalidateProject(id);
    return { ok: true, message: "Changes saved." };
  } catch (error) {
    return handleError(error);
  }
}

export async function deleteProjectAction(
  id: string,
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("project:delete", { projectId: id });
    await service.deleteProject(id, user.id);
    revalidateProject(id);
    return { ok: true, message: "Project deleted." };
  } catch (error) {
    return handleError(error);
  }
}

export async function addProjectMemberAction(
  projectId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("project:member:manage", { projectId });
    const userId = String(formData.get("userId") ?? "");
    if (!userId) return { ok: false, message: "Pick a user." };
    await service.addProjectMember(projectId, userId, user.id);
    revalidateProject(projectId);
    return { ok: true, message: "Member added." };
  } catch (error) {
    return handleError(error);
  }
}

export async function removeProjectMemberAction(
  projectId: string,
  userId: string,
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("project:member:manage", { projectId });
    await service.removeProjectMember(projectId, userId, user.id);
    revalidateProject(projectId);
    return { ok: true, message: "Member removed." };
  } catch (error) {
    return handleError(error);
  }
}
