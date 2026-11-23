import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { taskScope } from "@/lib/squad-filter";

export interface AdHocFilters {
  projectId?: string;
  status?: string;
  priority?: string;
  squadIds?: string[] | null;
}

export async function listAdHocRequests(filters: AdHocFilters = {}) {
  const { projectId, status, priority, squadIds } = filters;
  const where: Prisma.AdHocRequestWhereInput = {
    ...(projectId ? { projectId } : {}),
    ...(status ? { status: status as Prisma.AdHocRequestWhereInput["status"] } : {}),
    ...(priority ? { priority: priority as Prisma.AdHocRequestWhereInput["priority"] } : {}),
    ...taskScope(squadIds),
  };

  return prisma.adHocRequest.findMany({
    where,
    // No resueltos primero, luego por urgencia y fecha de solicitud.
    orderBy: [{ status: "asc" }, { priority: "asc" }, { requestedAt: "desc" }],
    include: { project: { select: { id: true, name: true } } },
  });
}

export type AdHocListItem = Awaited<ReturnType<typeof listAdHocRequests>>[number];

export async function getAdHocRequest(id: string) {
  return prisma.adHocRequest.findFirst({ where: { id } });
}
