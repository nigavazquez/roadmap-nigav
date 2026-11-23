import "server-only";
import { prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/dates";
import { projectScope } from "@/lib/squad-filter";
import { commitPeriodLabel } from "@/lib/business";
import {
  BLOCKER_STATUS_LABELS,
  PRIORITY_LABELS,
  PROJECT_STATUS_LABELS,
  RISK_FACTOR_LABELS,
  RISK_LEVEL_LABELS,
  RISK_STATUS_LABELS,
  SEMAPHORE_LABELS,
  TASK_STATUS_LABELS,
} from "@/config/enums";

export type DatasetKey = "projects" | "tasks" | "risks" | "blockers" | "kpis";

export interface ExportColumn {
  header: string;
  key: string;
}

export interface ExportDataset {
  filename: string;
  sheet: string;
  columns: ExportColumn[];
  rows: Record<string, string | number>[];
}

export interface ExportFilters {
  roadmapId?: string;
  projectId?: string;
  squadIds?: string[];
}

export const DATASET_LABELS: Record<DatasetKey, string> = {
  projects: "Projects",
  tasks: "Tasks",
  risks: "Risks",
  blockers: "Blockers",
  kpis: "Indicadores (KPI)",
};

function label<T extends string>(map: Record<T, string>, v: string): string {
  return (map as Record<string, string>)[v] ?? v;
}

function num(v: { toString(): string } | null | undefined): string {
  return v != null ? v.toString() : "";
}

async function userMap(): Promise<Map<string, string>> {
  const users = await prisma.user.findMany({
    select: { id: true, name: true, email: true },
  });
  return new Map(users.map((u) => [u.id, u.name ?? u.email]));
}

export async function getExportDataset(
  key: DatasetKey,
  filters: ExportFilters
): Promise<ExportDataset> {
  // El roadmap filtra a nivel proyecto; el alcance por squad entra por la
  // relación con el roadmap. Se pueden esparcir juntos: no comparten clave.
  const projByRoadmap = filters.roadmapId
    ? { roadmapId: filters.roadmapId }
    : undefined;
  const squadFilter = projectScope(filters.squadIds);

  // Lo que cuelga del proyecto —tareas, riesgos, bloqueos, KPIs— filtra por
  // `project:`. Los dos criterios van en un solo objeto: dos `project:` en el
  // mismo `where` se pisan y el segundo gana, que es como se pierde un filtro
  // sin que nada avise.
  const nestedProjectFilter = {
    ...(projByRoadmap ?? {}),
    ...squadFilter,
  };
  const nestedProject = Object.keys(nestedProjectFilter).length
    ? { project: nestedProjectFilter }
    : {};

  if (key === "projects") {
    const rows = await prisma.project.findMany({
      where: {
        ...(filters.projectId ? { id: filters.projectId } : {}),
        ...(projByRoadmap ?? {}),
        ...squadFilter,
      },
      orderBy: [{ priority: "asc" }],
      include: {
        roadmap: { select: { name: true } },
        owner: { select: { name: true, email: true } },
        category: { select: { name: true } },
        _count: { select: { tasks: true } },
      },
    });
    return {
      filename: "projects",
      sheet: "Projects",
      columns: [
        { header: "Project", key: "name" },
        { header: "Roadmap", key: "roadmap" },
        { header: "Status", key: "status" },
        { header: "Priority", key: "priority" },
        { header: "Category", key: "category" },
        { header: "Owner", key: "owner" },
        { header: "Commitment period", key: "commitPeriod" },
        { header: "Progress %", key: "progress" },
        { header: "Planned start", key: "plannedStart" },
        { header: "Planned end", key: "plannedEnd" },
        { header: "Actual start", key: "actualStart" },
        { header: "Actual end", key: "actualEnd" },
        { header: "Budget planned", key: "budgetPlanned" },
        { header: "Budget actual", key: "budgetActual" },
        { header: "Tasks", key: "tasks" },
      ],
      rows: rows.map((p) => ({
        name: p.name,
        roadmap: p.roadmap.name,
        status: label(PROJECT_STATUS_LABELS, p.status),
        priority: label(PRIORITY_LABELS, p.priority),
        category: p.category?.name ?? "",
        owner: p.owner?.name ?? p.owner?.email ?? "",
        commitPeriod:
          p.commitKind && p.commitStart
            ? commitPeriodLabel(p.commitKind, p.commitStart)
            : "",
        progress: p.progress,
        plannedStart: formatDate(p.plannedStart),
        plannedEnd: formatDate(p.plannedEnd),
        actualStart: formatDate(p.actualStart),
        actualEnd: formatDate(p.actualEnd),
        budgetPlanned: p.budgetNotApplicable ? "N/A" : num(p.budgetPlanned),
        budgetActual: p.budgetNotApplicable ? "N/A" : num(p.budgetActual),
        tasks: p._count.tasks,
      })),
    };
  }

  if (key === "tasks") {
    const rows = await prisma.task.findMany({
      where: {
        ...(filters.projectId ? { projectId: filters.projectId } : {}),
        ...nestedProject,
      },
      orderBy: [{ priority: "asc" }],
      include: {
        project: { select: { name: true } },
        phase: { select: { name: true } },
        assignees: {
          where: { isOwner: true },
          include: { user: { select: { name: true, email: true } } },
          take: 1,
        },
        tags: {
          orderBy: { createdAt: "asc" },
          select: { tag: { select: { name: true } } },
        },
      },
    });
    return {
      filename: "tareas",
      sheet: "Tasks",
      columns: [
        // Primera columna: es lo que hace comparable una fila exportada con lo
        // que se ve en pantalla. Sin el código, cruzar una planilla con el
        // tablero es cruzar títulos, que cambian.
        { header: "Code", key: "code" },
        { header: "Project", key: "project" },
        { header: "Phase", key: "phase" },
        { header: "Task", key: "title" },
        { header: "Tags", key: "tags" },
        { header: "Status", key: "status" },
        { header: "Priority", key: "priority" },
        { header: "Owner", key: "owner" },
        { header: "Start", key: "startDate" },
        { header: "Deadline", key: "dueDate" },
        { header: "Progress %", key: "progress" },
        { header: "Est. hours", key: "estimatedHours" },
        { header: "Hours/wk", key: "weeklyHours" },
        { header: "Hours used", key: "spentHours" },
      ],
      rows: rows.map((t) => ({
        code: t.code ?? "",
        project: t.project?.name ?? "—",
        phase: t.phase?.name ?? "",
        title: t.title,
        tags: t.tags.map((x) => x.tag.name).join(", "),
        status: label(TASK_STATUS_LABELS, t.status),
        priority: label(PRIORITY_LABELS, t.priority),
        owner: t.assignees[0]?.user.name ?? t.assignees[0]?.user.email ?? "",
        startDate: formatDate(t.startDate),
        dueDate: formatDate(t.dueDate),
        progress: t.progress,
        estimatedHours: num(t.estimatedHours),
        weeklyHours: num(t.weeklyHours),
        spentHours: num(t.spentHours),
      })),
    };
  }

  const users = await userMap();

  if (key === "risks") {
    const rows = await prisma.risk.findMany({
      where: {
        ...(filters.projectId ? { projectId: filters.projectId } : {}),
        ...nestedProject,
      },
      orderBy: [{ level: "desc" }],
      include: { project: { select: { name: true } } },
    });
    return {
      filename: "riesgos",
      sheet: "Risks",
      columns: [
        { header: "Project", key: "project" },
        { header: "Risk", key: "title" },
        { header: "Probability", key: "probability" },
        { header: "Impact", key: "impact" },
        { header: "Level", key: "level" },
        { header: "Status", key: "status" },
        { header: "Owner", key: "owner" },
        { header: "Target date", key: "targetDate" },
        { header: "Mitigation", key: "mitigation" },
      ],
      rows: rows.map((r) => ({
        project: r.project?.name ?? "—",
        title: r.title,
        probability: label(RISK_FACTOR_LABELS, r.probability),
        impact: label(RISK_FACTOR_LABELS, r.impact),
        level: label(RISK_LEVEL_LABELS, r.level),
        status: label(RISK_STATUS_LABELS, r.status),
        owner: r.ownerId ? (users.get(r.ownerId) ?? "") : "",
        targetDate: formatDate(r.targetDate),
        mitigation: r.mitigation ?? "",
      })),
    };
  }

  if (key === "blockers") {
    const rows = await prisma.blocker.findMany({
      where: {
        ...(filters.projectId ? { projectId: filters.projectId } : {}),
        ...nestedProject,
      },
      orderBy: [{ status: "asc" }],
      include: { project: { select: { name: true } } },
    });
    return {
      filename: "bloqueos",
      sheet: "Blockers",
      columns: [
        { header: "Project", key: "project" },
        { header: "Description", key: "description" },
        { header: "Status", key: "status" },
        { header: "Owner", key: "owner" },
        { header: "Detectado", key: "detectedAt" },
        { header: "Exp. resolution", key: "expectedResolutionAt" },
        { header: "Impact", key: "impact" },
      ],
      rows: rows.map((b) => ({
        project: b.project?.name ?? "",
        description: b.description,
        status: label(BLOCKER_STATUS_LABELS, b.status),
        owner: b.ownerId ? (users.get(b.ownerId) ?? "") : "",
        detectedAt: formatDate(b.detectedAt),
        expectedResolutionAt: formatDate(b.expectedResolutionAt),
        impact: b.impact ?? "",
      })),
    };
  }

  // kpis
  const rows = await prisma.kpi.findMany({
    where: {
      ...(filters.projectId ? { projectId: filters.projectId } : {}),
      ...nestedProject,
    },
    include: { project: { select: { name: true } } },
  });
  return {
    filename: "kpis",
    sheet: "KPIs",
    columns: [
      { header: "Project", key: "project" },
      { header: "Indicador", key: "name" },
      { header: "Actual", key: "current" },
      { header: "Target", key: "target" },
      { header: "Unit", key: "unit" },
      { header: "Frequency", key: "frequency" },
      { header: "Status light", key: "semaphore" },
      { header: "Owner", key: "owner" },
    ],
    rows: rows.map((k) => ({
      project: k.project?.name ?? "—",
      name: k.name,
      current: num(k.currentValue),
      target: num(k.targetValue),
      unit: k.unit ?? "",
      frequency: k.frequency ?? "",
      semaphore: label(SEMAPHORE_LABELS, k.semaphore),
      owner: k.ownerId ? (users.get(k.ownerId) ?? "") : "",
    })),
  };
}
