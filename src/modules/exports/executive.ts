import "server-only";
import { prisma } from "@/lib/prisma";
import { getDashboardData } from "@/modules/dashboard/queries";
import { projectScope } from "@/lib/squad-filter";

export async function getExecutiveData(squadIds?: string[] | null) {
  const scopeFilter = projectScope(squadIds);
  const [dashboard, projects, topRisks] = await Promise.all([
    getDashboardData(undefined, squadIds),
    prisma.project.findMany({
      where: scopeFilter,
      orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
      include: {
        roadmap: { select: { name: true } },
        owner: { select: { name: true, email: true } },
      },
    }),
    prisma.risk.findMany({
      where: {
        level: { in: ["CRITICAL", "HIGH"] },
        ...(Object.keys(scopeFilter).length ? { project: scopeFilter } : {}),
      },
      orderBy: { level: "desc" },
      take: 10,
      include: { project: { select: { name: true } } },
    }),
  ]);

  return {
    dashboard,
    projects: projects.map((p) => ({
      name: p.name,
      roadmap: p.roadmap.name,
      status: p.status,
      priority: p.priority,
      progress: p.progress,
      owner: p.owner?.name ?? p.owner?.email ?? "—",
    })),
    topRisks: topRisks.map((r) => ({
      title: r.title,
      project: r.project?.name ?? "—",
      level: r.level,
    })),
  };
}

export type ExecutiveData = Awaited<ReturnType<typeof getExecutiveData>>;
