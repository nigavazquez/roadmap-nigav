"use server";

import { revalidatePath } from "next/cache";
import { authorize } from "@/lib/rbac/session";
import { toClientError } from "@/lib/errors";
import type { ActionState } from "@/lib/action-state";
import { prisma } from "@/lib/prisma";
import * as service from "./session-service";

function handleError(error: unknown): ActionState {
  return { ok: false, message: toClientError(error).message };
}

/** La tribu del pedido, para ubicar la sesión bajo el techo de alcance. */
async function tribeOfItem(itemId: string): Promise<string | undefined> {
  const item = await prisma.wishlistItem.findFirst({
    where: { id: itemId },
    select: { tribe: true },
  });
  return item?.tribe;
}

async function tribeOfSession(sessionId: string): Promise<string | undefined> {
  const s = await prisma.estimationSession.findFirst({
    where: { id: sessionId },
    select: { item: { select: { tribe: true } } },
  });
  return s?.item.tribe;
}

function revalidate(itemId: string) {
  revalidatePath(`/wishlist/${itemId}/estimar`);
  revalidatePath("/wishlist");
}

export async function openSessionAction(
  itemId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("estimation:close", {
      tribe: await tribeOfItem(itemId),
    });
    const method =
      formData.get("method") === "CONVENTIONAL" ? "CONVENTIONAL" : "POKER";
    await service.openSession(itemId, method, user.id);
    revalidate(itemId);
    return { ok: true, message: "Estimation session open." };
  } catch (error) {
    return handleError(error);
  }
}

export async function addProposedTaskAction(
  itemId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("estimation:vote", {
      tribe: await tribeOfItem(itemId),
    });
    const title = String(formData.get("title") ?? "").trim();
    if (!title) return { ok: false, message: "The task needs a title." };

    await service.addProposedTask(
      itemId,
      {
        title,
        description: String(formData.get("description") ?? "").trim() || null,
        parentId: String(formData.get("parentId") ?? "") || null,
      },
      user.id
    );
    revalidate(itemId);
    return { ok: true, message: "Task added." };
  } catch (error) {
    return handleError(error);
  }
}

export async function removeProposedTaskAction(
  itemId: string,
  taskId: string,
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("estimation:vote", {
      tribe: await tribeOfItem(itemId),
    });
    await service.removeProposedTask(taskId, user.id);
    revalidate(itemId);
    return { ok: true, message: "Task removed." };
  } catch (error) {
    return handleError(error);
  }
}

export async function castVoteAction(
  itemId: string,
  sessionId: string,
  proposedTaskId: string,
  hours: number
): Promise<ActionState> {
  try {
    const user = await authorize("estimation:vote", {
      tribe: await tribeOfItem(itemId),
    });
    await service.castVote(sessionId, proposedTaskId, user.id, hours);
    revalidate(itemId);
    return { ok: true, message: "Vote recorded." };
  } catch (error) {
    return handleError(error);
  }
}

export async function revealSessionAction(
  itemId: string,
  sessionId: string,
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("estimation:close", {
      tribe: await tribeOfSession(sessionId),
    });
    await service.revealSession(sessionId, user.id);
    revalidate(itemId);
    return { ok: true, message: "Cards on the table." };
  } catch (error) {
    return handleError(error);
  }
}

export async function closeSessionAction(
  itemId: string,
  sessionId: string,
  agreed: service.AgreedInput[]
): Promise<ActionState> {
  try {
    const user = await authorize("estimation:close", {
      tribe: await tribeOfSession(sessionId),
    });
    await service.closeSession(sessionId, agreed, user.id);
    revalidate(itemId);
    return { ok: true, message: "Estimation closed and saved." };
  } catch (error) {
    return handleError(error);
  }
}
