import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { projectScope } from "@/lib/squad-filter";
import { VIEW_LIMIT } from "@/lib/limits";

export async function getGanttData(filters: {
  roadmapId?: string;
  projectId?: string;
  squadIds?: string[] | null;
}) {
  const where: Prisma.ProjectWhereInput = {
    ...(filters.projectId ? { id: filters.projectId } : {}),
    ...(filters.roadmapId ? { roadmapId: filters.roadmapId } : {}),
    ...projectScope(filters.squadIds),
  };

  return prisma.project.findMany({
    where,
    orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
    // Techo por proyecto, que es la fila del diagrama; sus tareas cuelgan de
    // cada uno. Ordena por prioridad: lo que se corta es lo menos urgente.
    take: VIEW_LIMIT,
    select: {
      id: true,
      name: true,
      status: true,
      progress: true,
      plannedStart: true,
      plannedEnd: true,
      actualStart: true,
      actualEnd: true,
      phases: {
        orderBy: [{ order: "asc" }, { createdAt: "asc" }],
        select: { id: true, name: true },
      },
      tasks: {
        orderBy: [{ createdAt: "asc" }],
        select: {
          id: true,
          title: true,
          status: true,
          progress: true,
          startDate: true,
          dueDate: true,
          baselineStart: true,
          baselineEnd: true,
          parentId: true,
          phaseId: true,
          // Responsable, para poder agrupar la vista por persona.
          assignees: {
            where: { isOwner: true },
            take: 1,
            select: { user: { select: { id: true, name: true, email: true } } },
          },
        },
      },
      milestones: {
        where: { targetDate: { not: null } },
        select: { id: true, name: true, targetDate: true, status: true },
      },
    },
  });
}

/**
 * Precedencias entre las tareas visibles.
 *
 * Un Gantt sin dependencias es un gráfico de barras ordenado por fecha: no
 * permite responder "si esto se corre, ¿qué más se corre?". Se traen sólo las
 * relaciones cuyos dos extremos están en pantalla, para no dibujar flechas
 * hacia tareas que el filtro dejó afuera.
 */
export async function getGanttDependencies(taskIds: string[]) {
  if (taskIds.length === 0) return [];
  const rows = await prisma.taskRelation.findMany({
    where: {
      kind: "PRECEDES",
      taskId: { in: taskIds },
      dependsOnId: { in: taskIds },
    },
    select: { taskId: true, dependsOnId: true, lagDays: true },
  });
  // `taskId` precede a `dependsOnId`: de la primera sale la flecha.
  return rows.map((r) => ({ fromId: r.taskId, toId: r.dependsOnId, lagDays: r.lagDays }));
}

/** Tareas del alcance que no se pueden dibujar por no tener fechas. */
export async function countTasksWithoutDates(filters: {
  roadmapId?: string;
  projectId?: string;
  squadIds?: string[] | null;
}) {
  return prisma.task.count({
    where: {
      dueDate: null,
      project: {
        ...(filters.projectId ? { id: filters.projectId } : {}),
        ...(filters.roadmapId ? { roadmapId: filters.roadmapId } : {}),
        ...projectScope(filters.squadIds),
      },
    },
  });
}
