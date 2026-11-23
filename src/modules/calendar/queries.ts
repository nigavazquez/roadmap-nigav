import "server-only";
import { squadWhere } from "@/lib/squad-filter";
import { VIEW_LIMIT } from "@/lib/limits";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export async function getCalendarEvents(filters: {
  roadmapId?: string;
  projectId?: string;
  squadIds?: string[] | null;
}) {
  const { roadmapId, projectId, squadIds } = filters;

  // Merge roadmapId and squadId into a single `project` clause to avoid key collision.
  const projectFilter = {
    ...(roadmapId ? { roadmapId } : {}),
    ...(squadIds ? { roadmap: squadWhere(squadIds) } : {}),
  };
  const byProject = Object.keys(projectFilter).length ? projectFilter : undefined;

  const taskWhere: Prisma.TaskWhereInput = { dueDate: { not: null } };
  if (projectId) taskWhere.projectId = projectId;
  else if (byProject) taskWhere.project = byProject;

  const msWhere: Prisma.MilestoneWhereInput = { targetDate: { not: null } };
  if (projectId) msWhere.projectId = projectId;
  else if (byProject) msWhere.project = byProject;

  const [tasks, milestones] = await Promise.all([
    prisma.task.findMany({
      where: taskWhere,
      // Techo por lista, y ordenadas por fecha: si se corta, se corta lo más
      // lejano, que es lo que menos urge ver en un calendario.
      take: VIEW_LIMIT,
      orderBy: { dueDate: "asc" },
      select: {
        id: true,
        title: true,
        dueDate: true,
        status: true,
        projectId: true,
        project: { select: { name: true } },
      },
    }),
    prisma.milestone.findMany({
      where: msWhere,
      take: VIEW_LIMIT,
      orderBy: { targetDate: "asc" },
      select: {
        id: true,
        name: true,
        targetDate: true,
        status: true,
        projectId: true,
        project: { select: { name: true } },
      },
    }),
  ]);

  return { tasks, milestones };
}
