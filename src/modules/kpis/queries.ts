import "server-only";
import { squadWhere } from "@/lib/squad-filter";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export interface KpiFilters {
  projectId?: string;
  roadmapId?: string;
  semaphore?: string;
  squadIds?: string[] | null;
}

export async function listKpis(filters: KpiFilters = {}) {
  const { projectId, roadmapId, semaphore, squadIds } = filters;
  // Merge roadmapId and squadId into a single `project` clause to avoid key collision.
  const projectFilter = {
    ...(roadmapId ? { roadmapId } : {}),
    ...(squadIds ? { roadmap: squadWhere(squadIds) } : {}),
  };
  const where: Prisma.KpiWhereInput = {
    ...(projectId ? { projectId } : {}),
    ...(Object.keys(projectFilter).length ? { project: projectFilter } : {}),
    ...(semaphore ? { semaphore: semaphore as Prisma.KpiWhereInput["semaphore"] } : {}),
  };

  return prisma.kpi.findMany({
    where,
    orderBy: [{ createdAt: "desc" }],
    include: { project: { select: { id: true, name: true } } },
  });
}

export type KpiListItem = Awaited<ReturnType<typeof listKpis>>[number];
