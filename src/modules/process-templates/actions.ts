"use server";

import { revalidatePath } from "next/cache";
import { authorize } from "@/lib/rbac/session";
import { toClientError } from "@/lib/errors";
import type { ActionState } from "@/lib/action-state";
import { prisma } from "@/lib/prisma";
import * as service from "./service";
import { getTemplateTree, type TemplateTree } from "./queries";
import type { TemplateInput, TemplateIssue } from "./validation";

function handleError(error: unknown): ActionState {
  return { ok: false, message: toClientError(error).message };
}

/** La tribu de una plantilla que ya existe, para autorizar contra ella. */
async function tribeOfTemplate(templateId: string): Promise<string> {
  const t = await prisma.processTemplate.findFirst({
    where: { id: templateId, deletedAt: null },
    select: { tribe: true },
  });
  // Inexistente y no prohibido, la misma regla que rige para las lecturas.
  if (!t) throw new Error("The resource does not exist.");
  return t.tribe;
}

export type SaveTemplateState = ActionState & {
  /// Los problemas ubicados en su nodo, para que el editor los marque donde
  /// están en vez de tirar un cartel general arriba de todo.
  issues?: TemplateIssue[];
};

export async function saveTemplateAction(
  input: TemplateInput & { templateId?: string }
): Promise<SaveTemplateState> {
  try {
    // La tribu de destino manda: editar una plantilla ajena se rechaza igual
    // que leerla, y crear una en una tribu que no se alcanza también.
    const tribe = input.templateId
      ? await tribeOfTemplate(input.templateId)
      : input.tribe;
    const user = await authorize("template:manage", { tribe });

    const r = await service.saveTemplate(input, user.id);
    revalidatePath("/settings");
    return {
      ok: true,
      message: `Saved. Published version ${r.version}.`,
    };
  } catch (error) {
    const base = handleError(error);
    const details = (error as { details?: unknown })?.details;
    return Array.isArray(details) ? { ...base, issues: details as TemplateIssue[] } : base;
  }
}

export async function retireTemplateAction(
  templateId: string,
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  try {
    const tribe = await tribeOfTemplate(templateId);
    const user = await authorize("template:manage", { tribe });
    await service.retireTemplate(templateId, user.id);
    revalidatePath("/settings");
    return {
      ok: true,
      message: "Template retired. Projects born from it do not change.",
    };
  } catch (error) {
    return handleError(error);
  }
}

export async function deleteTemplateAction(
  templateId: string,
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  try {
    const tribe = await tribeOfTemplate(templateId);
    const user = await authorize("template:manage", { tribe });
    await service.deleteTemplate(templateId, user.id);
    revalidatePath("/settings");
    return { ok: true, message: "Process deleted." };
  } catch (error) {
    return handleError(error);
  }
}

export async function restoreTemplateAction(
  templateId: string,
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  try {
    const tribe = await tribeOfTemplate(templateId);
    const user = await authorize("template:manage", { tribe });
    await service.restoreTemplate(templateId, user.id);
    revalidatePath("/settings");
    return { ok: true, message: "Template back in the catalogue." };
  } catch (error) {
    return handleError(error);
  }
}

/**
 * El árbol de una plantilla, para abrirlo en el editor.
 *
 * Es una acción y no una ruta de API: la autorización es la misma que la de
 * escribir —el catálogo de una tribu no se lee desde afuera— y así no hay un
 * segundo camino que mantener sincronizado.
 */
export async function getTemplateTreeAction(
  templateId: string
): Promise<{ ok: true; tree: TemplateTree } | { ok: false; message: string }> {
  try {
    const tribe = await tribeOfTemplate(templateId);
    await authorize("template:manage", { tribe });
    const tree = await getTemplateTree(templateId);
    if (!tree) return { ok: false, message: "The resource does not exist." };
    return { ok: true, tree };
  } catch (error) {
    return { ok: false, message: toClientError(error).message };
  }
}
