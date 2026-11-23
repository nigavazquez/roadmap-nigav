import "server-only";
import { squadWhere } from "@/lib/squad-filter";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export interface RiskFilters {
  projectId?: string;
  roadmapId?: string;
  level?: string;
  status?: string;
  squadIds?: string[] | null;
}

export async function listRisks(filters: RiskFilters = {}) {
  const { projectId, roadmapId, level, status, squadIds } = filters;
  // Merge roadmapId and squadId into a single `project` clause to avoid key collision.
  const projectFilter = {
    ...(roadmapId ? { roadmapId } : {}),
    ...(squadIds ? { roadmap: squadWhere(squadIds) } : {}),
  };
  const where: Prisma.RiskWhereInput = {
    ...(projectId ? { projectId } : {}),
    ...(Object.keys(projectFilter).length ? { project: projectFilter } : {}),
    ...(level ? { level: level as Prisma.RiskWhereInput["level"] } : {}),
    ...(status ? { status: status as Prisma.RiskWhereInput["status"] } : {}),
  };

  return prisma.risk.findMany({
    where,
    orderBy: [{ level: "desc" }, { createdAt: "desc" }],
    include: {
      project: { select: { id: true, name: true } },
    },
  });
}

export type RiskListItem = Awaited<ReturnType<typeof listRisks>>[number];

export async function getRisk(id: string) {
  return prisma.risk.findFirst({ where: { id } });
}
