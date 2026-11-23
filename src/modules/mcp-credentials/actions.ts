"use server";

import { revalidatePath } from "next/cache";
import { authorize } from "@/lib/rbac/session";
import { toClientError } from "@/lib/errors";
import type { ActionState } from "@/lib/action-state";
import * as service from "./service";

/**
 * El valor en claro viaja en la respuesta de esta acción y en ningún otro lado.
 * La pantalla lo muestra una vez; no se guarda y no se puede volver a pedir.
 */
export interface GenerateState extends ActionState {
  token?: string;
  hint?: string;
}

export async function generateCredentialAction(
  _prev: GenerateState,
  formData: FormData
): Promise<GenerateState> {
  try {
    // Emitir una credencial es dar acceso a la superficie de escritura: va con el
    // mismo permiso que administrar el catálogo, no con el de usar el servidor.
    const actor = await authorize("settings:manage");
    const userId = String(formData.get("userId") ?? "");
    const label = String(formData.get("label") ?? "").trim();
    if (!userId) return { ok: false, message: "Pick who it is issued to." };
    if (!label) return { ok: false, message: "Give it a name you will recognise." };

    const created = await service.generateCredential(userId, label, actor.id);
    revalidatePath("/admin/mcp");
    return {
      ok: true,
      message: "Credential created. Copy it now: it will not be shown again.",
      token: created.token,
      hint: created.hint,
    };
  } catch (error) {
    return { ok: false, message: toClientError(error).message };
  }
}

export async function revokeCredentialAction(
  id: string,
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  try {
    const actor = await authorize("settings:manage");
    await service.revokeCredential(id, actor.id);
    revalidatePath("/admin/mcp");
    return { ok: true, message: "Credential revoked." };
  } catch (error) {
    return { ok: false, message: toClientError(error).message };
  }
}

/*
  Las propias. La persona sale siempre de la sesión y nunca del formulario: no
  hay `userId` que se pueda cambiar para emitir o revocar a nombre de otro.
*/

export async function generateOwnCredentialAction(
  _prev: GenerateState,
  formData: FormData
): Promise<GenerateState> {
  try {
    const actor = await authorize("mcp:credential:self");
    const label = String(formData.get("label") ?? "").trim();
    if (!label) return { ok: false, message: "Give it a name you will recognise." };

    const created = await service.generateCredential(actor.id, label, actor.id, { own: true });
    revalidatePath("/settings");
    return {
      ok: true,
      message: "Credential created. Copy it now: it will not be shown again.",
      token: created.token,
      hint: created.hint,
    };
  } catch (error) {
    return { ok: false, message: toClientError(error).message };
  }
}

export async function revokeOwnCredentialAction(
  id: string,
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  try {
    const actor = await authorize("mcp:credential:self");
    await service.revokeCredential(id, actor.id, actor.id);
    revalidatePath("/settings");
    return { ok: true, message: "Credential revoked." };
  } catch (error) {
    return { ok: false, message: toClientError(error).message };
  }
}
