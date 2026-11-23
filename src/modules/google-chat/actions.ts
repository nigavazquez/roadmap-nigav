"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/rbac/session";
import { toClientError } from "@/lib/errors";
import type { ActionState } from "@/lib/action-state";
import * as service from "./service";

/*
  Cada persona maneja sólo su propia conexión: no hay permiso de rol en juego y
  nadie, ni un administrador, elige los chats de otro.
*/

export async function saveChatSpacesAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const user = await requireUser();
    const spaces = formData.getAll("space").map(String).filter(Boolean);
    await service.setSpaces(user.id, spaces);
    revalidatePath("/settings");
    return {
      ok: true,
      message: spaces.length
        ? `Roadmap IT can now read ${spaces.length} space${spaces.length === 1 ? "" : "s"}.`
        : "No spaces chosen: Roadmap IT reads nothing from Google Chat.",
    };
  } catch (error) {
    return { ok: false, message: toClientError(error).message };
  }
}

export async function disconnectChatAction(
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  try {
    const user = await requireUser();
    await service.disconnect(user.id);
    revalidatePath("/settings");
    return { ok: true, message: "Google Chat disconnected. Roadmap IT no longer keeps any access." };
  } catch (error) {
    return { ok: false, message: toClientError(error).message };
  }
}
