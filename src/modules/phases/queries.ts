import "server-only";
import { prisma } from "@/lib/prisma";

/** Fases de un proyecto, ordenadas. */
export async function listProjectPhases(projectId: string) {
  return prisma.phase.findMany({
    where: { projectId },
    orderBy: [{ order: "asc" }, { createdAt: "asc" }],
  });
}

export async function getPhaseContext(id: string) {
  return prisma.phase.findFirst({
    where: { id },
    select: { projectId: true },
  });
}
