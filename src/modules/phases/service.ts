import "server-only";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/audit";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { recomputeProject } from "@/modules/tasks/service";
import type { PhaseFormInput } from "./schema";

export async function createPhase(
  projectId: string,
  input: PhaseFormInput,
  actorId: string | null
) {
  const last = await prisma.phase.findFirst({
    where: { projectId },
    orderBy: { order: "desc" },
    select: { order: true },
  });
  const phase = await prisma.phase.create({
    data: {
      projectId,
      name: input.name,
      description: input.description ?? null,
      order: (last?.order ?? -1) + 1,
    },
  });
  await logActivity({
    actorId,
    action: "CREATE",
    entityType: "Phase",
    entityId: phase.id,
    newValue: phase.name,
  });
  return phase;
}

export async function updatePhase(
  id: string,
  input: PhaseFormInput,
  actorId: string | null
) {
  const before = await prisma.phase.findFirst({ where: { id } });
  if (!before) throw new NotFoundError("The phase does not exist.");
  const after = await prisma.phase.update({
    where: { id },
    data: { name: input.name, description: input.description ?? null },
  });
  if (before.name !== after.name) {
    await logActivity({
      actorId,
      action: "UPDATE",
      entityType: "Phase",
      entityId: id,
      field: "name",
      oldValue: before.name,
      newValue: after.name,
    });
  }
  return after;
}

export async function deletePhase(id: string, actorId: string | null) {
  const before = await prisma.phase.findFirst({ where: { id } });
  if (!before) throw new NotFoundError("The phase does not exist.");

  // Las tareas de la fase pasan a "Sin fase" (no se eliminan).
  await prisma.task.updateMany({
    where: { phaseId: id },
    data: { phaseId: null },
  });
  await prisma.phase.delete({ where: { id } });

  await logActivity({
    actorId,
    action: "DELETE",
    entityType: "Phase",
    entityId: id,
    oldValue: before.name,
  });
}

export async function movePhase(
  id: string,
  direction: "up" | "down"
) {
  const cur = await prisma.phase.findFirst({
    where: { id },
    select: { id: true, projectId: true, order: true },
  });
  if (!cur) throw new NotFoundError("The phase does not exist.");

  const neighbor = await prisma.phase.findFirst({
    where: {
      projectId: cur.projectId,
      order: direction === "up" ? { lt: cur.order } : { gt: cur.order },
    },
    orderBy: { order: direction === "up" ? "desc" : "asc" },
    select: { id: true, order: true },
  });
  if (!neighbor) return;

  await prisma.$transaction([
    prisma.phase.update({ where: { id: cur.id }, data: { order: neighbor.order } }),
    prisma.phase.update({ where: { id: neighbor.id }, data: { order: cur.order } }),
  ]);
}

/**
 * Mueve una fase a otro proyecto, con su trabajo.
 *
 * Existe porque una fase termina en el proyecto equivocado más seguido de lo
 * que parece —al migrar trabajo, sobre todo—, y hasta ahora la única salida era
 * recrearla a mano y perder su identidad, su descripción y sus tareas.
 *
 * Se conserva el identificador de la fase a propósito: recrearla lo cambiaría, y
 * con él cualquier referencia que alguien haya guardado.
 *
 * **Las tareas se mudan con ella.** No es un detalle: una tarea guarda su
 * proyecto además de su fase, así que mover sólo la fase dejaría tareas
 * apuntando a un proyecto distinto del de su propia fase —invisibles en el
 * listado del proyecto nuevo y fantasmas en el viejo—. Y se arrastra el subárbol
 * completo, porque una subtarea hereda la fase de su padre pero puede no tenerla
 * escrita.
 */
export async function movePhaseToProject(
  phaseId: string,
  targetProjectId: string,
  actorId: string | null
) {
  const phase = await prisma.phase.findFirst({
    where: { id: phaseId },
    include: { project: { select: { id: true, name: true, roadmapId: true } } },
  });
  if (!phase) throw new NotFoundError("The phase does not exist.");

  const target = await prisma.project.findFirst({
    where: { id: targetProjectId },
    select: { id: true, name: true, roadmapId: true },
  });
  if (!target) throw new NotFoundError("The target project does not exist.");

  if (target.id === phase.project.id) {
    throw new ValidationError("The phase is already in that project.");
  }
  /*
    Sólo dentro del mismo roadmap. Cruzar de roadmap puede cambiar de squad, y
    entonces el trabajo cambiaría de dueño sin que nadie lo decida: eso es mover
    el proyecto, no una fase suya.
  */
  if (target.roadmapId !== phase.project.roadmapId) {
    throw new ValidationError(
      "A phase can only be moved to a project in the same roadmap."
    );
  }

  // Las tareas de la fase, y todo lo que cuelgue de ellas.
  const ids: string[] = [];
  let frontera = (
    await prisma.task.findMany({ where: { phaseId }, select: { id: true } })
  ).map((t) => t.id);
  while (frontera.length > 0) {
    ids.push(...frontera);
    frontera = (
      await prisma.task.findMany({
        where: { parentId: { in: frontera } },
        select: { id: true },
      })
    ).map((t) => t.id);
  }

  const ultima = await prisma.phase.findFirst({
    where: { projectId: targetProjectId },
    orderBy: { order: "desc" },
    select: { order: true },
  });

  await prisma.$transaction([
    prisma.phase.update({
      where: { id: phaseId },
      data: { projectId: targetProjectId, order: (ultima?.order ?? -1) + 1 },
    }),
    ...(ids.length > 0
      ? [
          prisma.task.updateMany({
            where: { id: { in: ids } },
            data: { projectId: targetProjectId },
          }),
        ]
      : []),
  ]);

  // Los dos proyectos cambiaron de contenido: el de origen perdió horas y el de
  // destino las ganó, y el avance de ambos sale de sus tareas.
  await recomputeProject(phase.project.id);
  await recomputeProject(targetProjectId);

  await logActivity({
    actorId,
    action: "UPDATE",
    entityType: "Phase",
    entityId: phaseId,
    field: "projectId",
    oldValue: phase.project.name,
    newValue: target.name,
  });

  return { id: phaseId, movedTasks: ids.length, target: target.name };
}
