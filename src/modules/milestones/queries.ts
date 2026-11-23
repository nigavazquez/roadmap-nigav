import "server-only";
import { squadWhere } from "@/lib/squad-filter";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export interface MilestoneFilters {
  projectId?: string;
  roadmapId?: string;
  status?: string;
  squadIds?: string[] | null;
}

export async function listMilestones(filters: MilestoneFilters = {}) {
  const { projectId, roadmapId, status, squadIds } = filters;
  // Merge roadmapId and squadId into a single `project` clause to avoid key collision.
  const projectFilter = {
    ...(roadmapId ? { roadmapId } : {}),
    ...(squadIds ? { roadmap: squadWhere(squadIds) } : {}),
  };
  const where: Prisma.MilestoneWhereInput = {
    ...(projectId ? { projectId } : {}),
    ...(Object.keys(projectFilter).length ? { project: projectFilter } : {}),
    ...(status ? { status: status as Prisma.MilestoneWhereInput["status"] } : {}),
  };

  return prisma.milestone.findMany({
    where,
    orderBy: [{ targetDate: "asc" }, { createdAt: "asc" }],
    include: {
      project: { select: { id: true, name: true } },
      deliverables: { orderBy: { createdAt: "asc" } },
    },
  });
}

export type MilestoneListItem = Awaited<
  ReturnType<typeof listMilestones>
>[number];

export async function getMilestoneContext(id: string) {
  const m = await prisma.milestone.findFirst({
    where: { id },
    select: { projectId: true },
  });
  return m;
}
