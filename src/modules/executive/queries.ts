import "server-only";
import { prisma } from "@/lib/prisma";
import { formatDate, toDateInputValue } from "@/lib/dates";
import { projectScope } from "@/lib/squad-filter";

export interface ExecProject {
  name: string;
  cat: string;
  status: string;
  priority: string;
  progress: number;
  done: number;
  total: number;
  start: string | null; // YYYY-MM-DD (AR) o null
  end: string | null;
  sla: string | null;
  risks: number;
  risksHigh: number;
}

export interface ExecAdHoc {
  title: string;
  requestedBy: string | null;
  project: string | null;
  priority: string;
  status: string;
  impact: string | null;
  dueDate: string | null;
}

export interface ExecSummary {
  asOf: string; // etiqueta legible: "20 July 2026"
  today: string; // YYYY-MM-DD (AR)
  scopeLabel: string; // "All roadmaps" o el nombre del roadmap
  projects: ExecProject[];
  adHoc: ExecAdHoc[]; // pedidos urgentes abiertos (trabajo no planificado)
}

/**
 * Datos a nivel de proyecto para el resumen ejecutivo. Las relaciones anidadas
 * (tasks/risks) ya excluyen soft-deleted por la extensión de Prisma.
 */
export async function getExecutiveSummary(roadmapId?: string, squadIds?: string[] | null): Promise<ExecSummary> {
  const projectWhere = { ...(roadmapId ? { roadmapId } : {}), ...projectScope(squadIds) };
  // En un resumen por roadmap/squad, los pedidos son los que afectan a proyectos de
  // ese scope; en el global, todos (incluidos los "General" sin proyecto).
  const adHocProjectFilter = {
    ...(roadmapId ? { roadmapId } : {}),
    ...projectScope(squadIds),
  };
  const adHocWhere = Object.keys(adHocProjectFilter).length
    ? { project: adHocProjectFilter }
    : {};

  const roadmap = roadmapId
    ? await prisma.roadmap.findFirst({ where: { id: roadmapId }, select: { name: true } })
    : null;
  const scopeLabel = roadmap?.name ?? "All roadmaps";

  const openRequests = await prisma.adHocRequest.findMany({
    // Todos los pedidos (abiertos primero por orden del enum de estado), para
    // reflejar también el trabajo urgente ya atendido en el período.
    where: adHocWhere,
    orderBy: [{ status: "asc" }, { priority: "asc" }, { requestedAt: "desc" }],
    select: {
      title: true,
      requestedBy: true,
      priority: true,
      status: true,
      impact: true,
      dueDate: true,
      project: { select: { name: true } },
    },
  });
  const adHoc: ExecAdHoc[] = openRequests.map((r) => ({
    title: r.title,
    requestedBy: r.requestedBy,
    project: r.project?.name ?? null,
    priority: r.priority,
    status: r.status,
    impact: r.impact,
    dueDate: r.dueDate ? toDateInputValue(r.dueDate) : null,
  }));

  const rows = await prisma.project.findMany({
    where: projectWhere,
    orderBy: [{ createdAt: "asc" }],
    select: {
      name: true,
      status: true,
      priority: true,
      progress: true,
      plannedStart: true,
      plannedEnd: true,
      slaCommitment: true,
      category: { select: { name: true } },
      tasks: {
        where: { parentId: { not: null } },
        select: { status: true },
      },
      risks: { select: { level: true } },
    },
  });

  const projects: ExecProject[] = rows.map((p) => {
    const total = p.tasks.length;
    const done = p.tasks.filter((t) => t.status === "COMPLETED").length;
    const risksHigh = p.risks.filter(
      (r) => r.level === "CRITICAL" || r.level === "HIGH"
    ).length;
    return {
      name: p.name,
      cat: p.category?.name ?? "No category",
      status: p.status,
      priority: p.priority,
      progress: p.progress,
      done,
      total,
      start: p.plannedStart ? toDateInputValue(p.plannedStart) : null,
      end: p.plannedEnd ? toDateInputValue(p.plannedEnd) : null,
      sla: p.slaCommitment ?? null,
      risks: p.risks.length,
      risksHigh,
    };
  });

  return {
    asOf: formatDate(new Date(), "d MMMM yyyy"),
    today: toDateInputValue(new Date()),
    scopeLabel,
    projects,
    adHoc,
  };
}
