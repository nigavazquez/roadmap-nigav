"use server";

import { revalidatePath } from "next/cache";
import { authorize } from "@/lib/rbac/session";
import { toClientError } from "@/lib/errors";
import type { ActionState } from "@/lib/action-state";
import { prisma } from "@/lib/prisma";
import {
  captureSchema,
  disposeSchema,
  formDataToObject,
  triageSchema,
} from "./schema";
import * as service from "./service";

const INVALID: ActionState = { ok: false, message: "Check the highlighted fields." };

function handleError(error: unknown): ActionState {
  return { ok: false, message: toClientError(error).message };
}

function revalidate() {
  revalidatePath("/wishlist");
}

/**
 * Tribu a la que se le pide, para ubicar el pedido bajo el techo de alcance.
 * Sin esto, quien conduce una tribu podría curar pedidos de otra.
 */
async function tribeOf(id: string): Promise<string | undefined> {
  const item = await prisma.wishlistItem.findFirst({
    where: { id },
    select: { tribe: true },
  });
  return item?.tribe;
}

export async function captureItemAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    // Pedir está abierto a cualquier sesión: quien tiene el dolor no es quien
    // prioriza, y exigir un rol devuelve a la gente a la planilla.
    const user = await authorize("wishlist:create");
    const parsed = captureSchema.safeParse(formDataToObject(formData));
    if (!parsed.success) {
      return { ...INVALID, errors: parsed.error.flatten().fieldErrors };
    }
    const item = await service.captureItem(parsed.data, user.id);
    revalidate();
    return { ok: true, message: `Request recorded as ${item.code}.` };
  } catch (error) {
    return handleError(error);
  }
}

export async function triageItemAction(
  id: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("wishlist:triage", { tribe: await tribeOf(id) });
    const parsed = triageSchema.safeParse(formDataToObject(formData));
    if (!parsed.success) {
      return { ...INVALID, errors: parsed.error.flatten().fieldErrors };
    }
    await service.triageItem(id, parsed.data, user.id);
    revalidate();
    return { ok: true, message: "Request updated." };
  } catch (error) {
    return handleError(error);
  }
}

export async function disposeItemAction(
  id: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("wishlist:triage", { tribe: await tribeOf(id) });
    const parsed = disposeSchema.safeParse(formDataToObject(formData));
    if (!parsed.success) {
      return { ...INVALID, errors: parsed.error.flatten().fieldErrors };
    }
    await service.disposeItem(id, parsed.data, user.id);
    revalidate();
    return { ok: true, message: "Decision recorded." };
  } catch (error) {
    return handleError(error);
  }
}

export async function clearDispositionAction(
  id: string,
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("wishlist:triage", { tribe: await tribeOf(id) });
    await service.clearDisposition(id, user.id);
    revalidate();
    return { ok: true, message: "Decision undone." };
  } catch (error) {
    return handleError(error);
  }
}

export async function addDependencyAction(
  itemId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("wishlist:triage", {
      tribe: await tribeOf(itemId),
    });
    const dependsOnId = String(formData.get("dependsOnId") ?? "");
    if (!dependsOnId) return { ok: false, message: "Pick which request it depends on." };
    await service.addDependency(itemId, dependsOnId, user.id);
    revalidate();
    return { ok: true, message: "Dependency added." };
  } catch (error) {
    return handleError(error);
  }
}

export async function removeDependencyAction(
  itemId: string,
  dependsOnId: string,
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("wishlist:triage", {
      tribe: await tribeOf(itemId),
    });
    await service.removeDependency(itemId, dependsOnId, user.id);
    revalidate();
    return { ok: true, message: "Dependency removed." };
  } catch (error) {
    return handleError(error);
  }
}

/**
 * Guarda el orden de una ronda completo.
 *
 * Recibe la secuencia entera y no un movimiento: el orden es del conjunto, y
 * persistirlo de a un movimiento deja la ronda a medio ordenar si algo falla.
 */
export async function saveRankingAction(
  roundId: string,
  orderedIds: string[]
): Promise<ActionState> {
  try {
    const round = await prisma.wishlistRound.findFirst({
      where: { id: roundId },
      select: { tribe: true },
    });
    const user = await authorize("wishlist:round:manage", {
      tribe: round?.tribe,
    });
    await service.saveRanking(roundId, orderedIds, user.id);
    revalidate();
    return { ok: true, message: "Order saved." };
  } catch (error) {
    return handleError(error);
  }
}

export async function deleteItemAction(
  id: string,
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("wishlist:triage", { tribe: await tribeOf(id) });
    await service.deleteItem(id, user.id);
    revalidate();
    return { ok: true, message: "Request deleted." };
  } catch (error) {
    return handleError(error);
  }
}
