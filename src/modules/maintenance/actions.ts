"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { authorize } from "@/lib/rbac/session";
import { toClientError } from "@/lib/errors";
import type { ActionState } from "@/lib/action-state";
import { recomputeProject } from "@/modules/tasks/service";

/**
 * Recalcula el avance y las horas derivadas de todos los proyectos.
 *
 * Estos valores **se guardan**, no se calculan al leerlos: cuando cambia la
 * fórmula, lo viejo sigue ahí hasta que algo lo toque. Pasó al dejar de contar
 * el trabajo cancelado, y va a volver a pasar.
 *
 * Vive en la aplicación y no en un script porque la imagen de producción sólo
 * lleva la salida de Next, el esquema y `node_modules`: un script en `scripts/`
 * no se puede correr donde hace falta. Y la fórmula vive en el dominio, así que
 * reescribirla en SQL sería una segunda versión que se despega de la primera.
 *
 * Es idempotente: sólo reescribe lo derivado, y correrlo dos veces da lo mismo.
 */
export async function recomputeDerivedAction(): Promise<ActionState> {
  try {
    await authorize("settings:manage");

    const proyectos = await prisma.project.findMany({
      select: { id: true, derivedProgress: true, derivedEstimatedHours: true },
    });

    let cambiados = 0;
    for (const p of proyectos) {
      await recomputeProject(p.id);
      const after = await prisma.project.findFirst({
        where: { id: p.id },
        select: { derivedProgress: true, derivedEstimatedHours: true },
      });
      const mismoAvance = after?.derivedProgress === p.derivedProgress;
      const mismasHoras =
        String(after?.derivedEstimatedHours ?? "") ===
        String(p.derivedEstimatedHours ?? "");
      if (!mismoAvance || !mismasHoras) cambiados += 1;
    }

    revalidatePath("/", "layout");
    return {
      ok: true,
      message:
        cambiados === 0
          ? `${proyectos.length} projects reviewed: none changed.`
          : `${proyectos.length} projects reviewed, ${cambiados} fixed.`,
    };
  } catch (error) {
    return { ok: false, message: toClientError(error).message };
  }
}
