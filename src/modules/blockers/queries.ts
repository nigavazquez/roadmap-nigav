import "server-only";
import { squadWhere } from "@/lib/squad-filter";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export interface BlockerFilters {
  projectId?: string;
  roadmapId?: string;
  status?: string;
  squadIds?: string[] | null;
}

export async function listBlockers(filters: BlockerFilters = {}) {
  const { projectId, roadmapId, status, squadIds } = filters;
  // Merge roadmapId and squadId into a single `project` clause to avoid key collision.
  const projectFilter = {
    ...(roadmapId ? { roadmapId } : {}),
    ...(squadIds ? { roadmap: squadWhere(squadIds) } : {}),
  };
  const where: Prisma.BlockerWhereInput = {
    ...(projectId ? { projectId } : {}),
    ...(Object.keys(projectFilter).length ? { project: projectFilter } : {}),
    ...(status ? { status: status as Prisma.BlockerWhereInput["status"] } : {}),
  };

  return prisma.blocker.findMany({
    where,
    orderBy: [{ status: "asc" }, { detectedAt: "desc" }],
    include: { project: { select: { id: true, name: true } } },
  });
}

export type BlockerListItem = Awaited<ReturnType<typeof listBlockers>>[number];

export async function getBlocker(id: string) {
  return prisma.blocker.findFirst({ where: { id } });
}
