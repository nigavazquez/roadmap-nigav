"use server";

import { revalidatePath } from "next/cache";
import { authorize } from "@/lib/rbac/session";
import { toClientError } from "@/lib/errors";
import type { ActionState } from "@/lib/action-state";
import { prisma } from "@/lib/prisma";
import {
  formDataToObject,
  openRoundSchema,
  reopenRoundSchema,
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
 * La tribu de una ronda, para que `authorize` pueda ubicarla bajo el techo de
 * alcance. Sin esto, quien conduce una tribu podría cerrar la ronda de otra.
 */
async function tribeOf(id: string): Promise<string | undefined> {
  const round = await prisma.wishlistRound.findFirst({
    where: { id },
    select: { tribe: true },
  });
  return round?.tribe;
}

export async function openRoundAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const parsed = openRoundSchema.safeParse(formDataToObject(formData));
    if (!parsed.success) {
      return { ...INVALID, errors: parsed.error.flatten().fieldErrors };
    }
    const user = await authorize("wishlist:round:manage", {
      tribe: parsed.data.tribe,
    });
    await service.openRound(parsed.data, user.id);
    revalidate();
    return { ok: true, message: "Round open. Requests can be filed now." };
  } catch (error) {
    return handleError(error);
  }
}

export async function closeRoundAction(
  id: string,
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("wishlist:round:manage", {
      tribe: await tribeOf(id),
    });
    await service.closeRound(id, user.id);
    revalidate();
    return {
      ok: true,
      message: "Intake closed. The requests are frozen; now they get ordered.",
    };
  } catch (error) {
    return handleError(error);
  }
}

export async function reopenRoundAction(
  id: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("wishlist:round:manage", {
      tribe: await tribeOf(id),
    });
    const parsed = reopenRoundSchema.safeParse(formDataToObject(formData));
    if (!parsed.success) {
      return { ...INVALID, errors: parsed.error.flatten().fieldErrors };
    }
    await service.reopenRound(id, parsed.data, user.id);
    revalidate();
    return { ok: true, message: "Round reopened, with the reason recorded." };
  } catch (error) {
    return handleError(error);
  }
}

export async function advanceRoundAction(
  id: string,
  to: "ESTIMATING" | "CLOSED",
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("wishlist:round:manage", {
      tribe: await tribeOf(id),
    });
    await service.advanceRound(id, to, user.id);
    revalidate();
    return {
      ok: true,
      message: to === "ESTIMATING" ? "Round in estimation." : "Ronda terminada.",
    };
  } catch (error) {
    return handleError(error);
  }
}

export async function deleteRoundAction(
  id: string,
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  try {
    const user = await authorize("wishlist:round:manage", {
      tribe: await tribeOf(id),
    });
    await service.deleteRound(id, user.id);
    revalidate();
    return { ok: true, message: "Round deleted." };
  } catch (error) {
    return handleError(error);
  }
}
