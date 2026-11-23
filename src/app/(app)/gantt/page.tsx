import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/rbac/session";
import {
  countTasksWithoutDates,
  getGanttData,
  getGanttDependencies,
} from "@/modules/gantt/queries";
import { listRoadmaps } from "@/modules/roadmaps/queries";
import { listSprints } from "@/modules/sprints/queries";
import { listProjects } from "@/modules/projects/queries";
import { getActiveSquad, resolveDefaultRoadmapId } from "@/lib/squad-context";
import { SquadChip } from "@/components/shared/squad-chip";
import { PageHeader } from "@/components/shared/page-header";
import { FilterBar } from "@/components/shared/filter-bar";
import { Button } from "@/components/ui/button";
import { GanttChart, type GanttRow } from "@/components/gantt/gantt-chart";
import { TruncationNotice } from "@/components/shared/truncation-notice";
import { toDateInputValue } from "@/lib/dates";
import { filterHref } from "@/lib/filters";
import { hitLimit } from "@/lib/limits";

export const metadata: Metadata = { title: "Gantt" };

type SP = Record<string, string | undefined>;

const ymd = (d: Date | null): string | null => toDateInputValue(d) || null;

type GanttTask = {
  id: string;
  title: string;
  status: string;
  progress: number;
  startDate: Date | null;
  dueDate: Date | null;
  baselineStart: Date | null;
  baselineEnd: Date | null;
  parentId: string | null;
  phaseId: string | null;
  assignees: { user: { id: string; name: string | null; email: string } }[];
};

export default async function GanttPage({
  searchParams,
}: {
  searchParams: Promise<SP>;
}) {
  await requireUser();
  const sp = await searchParams;
  const active = await getActiveSquad();
  const roadmapId = await resolveDefaultRoadmapId(active.squadId, sp.roadmapId);

  const filters = { roadmapId, projectId: sp.projectId, squadIds: active.scopeIds };
  const [projects, roadmaps, projectList, sinFechas] = await Promise.all([
    getGanttData(filters),
    listRoadmaps(active.scopeIds),
    listProjects({ squadIds: active.scopeIds, roadmapId }),
    countTasksWithoutDates(filters),
  ]);
  const sprints = await listSprints();

  const view = sp.view === "person" ? "person" : "project";
  const visibleTaskIds = projects.flatMap((p) => p.tasks.map((t) => t.id));
  const dependencies = await getGanttDependencies(visibleTaskIds);

  /** Tareas que tienen subtareas, en todo el alcance visible. */
  const withSubtasks = new Set(
    projects.flatMap((p) =>
      (p.tasks as GanttTask[]).map((t) => t.parentId).filter((id): id is string => !!id)
    )
  );

  /** Responsable de una tarea, o null si no tiene. */
  const ownerOf = (t: GanttTask) => {
    const u = t.assignees[0]?.user;
    return u ? (u.name ?? u.email) : null;
  };

  const rows: GanttRow[] = [];
  for (const p of projects) {
    const projRowId = `p-${p.id}`;
    rows.push({
      id: projRowId,
      parentRowId: null,
      label: p.name,
      kind: "project",
      href: `/projects/${p.id}`,
      depth: 0,
      start: ymd(p.plannedStart ?? p.actualStart),
      end: ymd(p.plannedEnd ?? p.actualEnd),
      point: null,
      progress: p.progress,
      status: p.status,
    });

    const byParent = new Map<string | null, GanttTask[]>();
    for (const t of p.tasks as GanttTask[]) {
      const arr = byParent.get(t.parentId) ?? [];
      arr.push(t);
      byParent.set(t.parentId, arr);
    }
    const pushSubtree = (t: GanttTask, depth: number, parentRowId: string) => {
      rows.push({
        id: `t-${t.id}`,
        parentRowId,
        label: t.title,
        kind: "task",
        depth,
        start: ymd(t.startDate),
        end: ymd(t.dueDate),
        baselineStart: ymd(t.baselineStart),
        baselineEnd: ymd(t.baselineEnd),
        point: null,
        ownerName: ownerOf(t),
        hasSubtasks: withSubtasks.has(t.id),
        // Abre el detalle en el propio Gantt, sin perder el gráfico.
        taskId: t.id,
        progress: t.progress,
        status: t.status,
      });
      for (const c of byParent.get(t.id) ?? []) pushSubtree(c, depth + 1, `t-${t.id}`);
    };

    const roots = byParent.get(null) ?? [];

    // Tareas agrupadas por fase.
    for (const ph of p.phases) {
      const phaseRoots = roots.filter((t) => t.phaseId === ph.id);
      if (phaseRoots.length === 0) continue;
      const phaseRowId = `ph-${ph.id}`;
      rows.push({
        id: phaseRowId,
        parentRowId: projRowId,
        label: ph.name,
        kind: "phase",
        href: `/projects/${p.id}`,
        depth: 1,
        start: null,
        end: null,
        point: null,
        progress: 0,
        status: "",
      });
      for (const r of phaseRoots) pushSubtree(r, 2, phaseRowId);
    }

    // Tareas sin fase.
    for (const r of roots.filter((t) => !t.phaseId)) pushSubtree(r, 1, projRowId);

    for (const m of p.milestones) {
      rows.push({
        id: `m-${m.id}`,
        parentRowId: projRowId,
        label: m.name,
        kind: "milestone",
        depth: 1,
        start: null,
        end: null,
        point: ymd(m.targetDate),
        progress: 0,
        status: m.status,
      });
    }
  }

  // Vista por persona: una fila por responsable con sus tareas debajo. Lo que
  // se busca acá es la superposición —cuántas cosas tiene cada uno abiertas al
  // mismo tiempo—, que en el árbol por proyecto queda repartida entre fases.
  const personRows: GanttRow[] = [];
  if (view === "person") {
    const byPerson = new Map<
      string,
      { label: string; tasks: (GanttTask & { projectName: string; projectId: string })[] }
    >();
    for (const p of projects) {
      for (const t of p.tasks as GanttTask[]) {
        const u = t.assignees[0]?.user;
        const key = u?.id ?? "__sin-asignar__";
        const label = u ? (u.name ?? u.email) : "Unassigned";
        const entry = byPerson.get(key) ?? { label, tasks: [] };
        entry.tasks.push({ ...t, projectName: p.name, projectId: p.id });
        byPerson.set(key, entry);
      }
    }
    const ordered = [...byPerson.entries()].sort((a, b) => {
      // "Unassigned" al final: es una bolsa, no una persona.
      if (a[0] === "__sin-asignar__") return 1;
      if (b[0] === "__sin-asignar__") return -1;
      return b[1].tasks.length - a[1].tasks.length;
    });
    for (const [key, entry] of ordered) {
      const rowId = `u-${key}`;
      personRows.push({
        id: rowId,
        parentRowId: null,
        label: entry.label,
        kind: "person",
        depth: 0,
        start: null,
        end: null,
        point: null,
        progress: 0,
        status: "IN_PROGRESS",
      });
      for (const t of entry.tasks) {
        personRows.push({
          id: `u-${key}-t-${t.id}`,
          parentRowId: rowId,
          label: t.title,
          kind: "task",
          depth: 1,
          start: ymd(t.startDate),
          end: ymd(t.dueDate),
          baselineStart: ymd(t.baselineStart),
          baselineEnd: ymd(t.baselineEnd),
          point: null,
          // Agrupadas por persona, repetir su nombre en cada fila sería ruido;
          // lo que falta ahí es de qué proyecto es la tarea.
          ownerName: t.projectName,
          hasSubtasks: withSubtasks.has(t.id),
          taskId: t.id,
          progress: t.progress,
          status: t.status,
        });
      }
    }
  }

  const todayYMD = toDateInputValue(new Date());

  return (
    // Columna de alto fijo: los filtros y la leyenda no se mueven y el gráfico
    // se queda con el resto, para que su scroll horizontal quede a la vista.
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader
        title="Gantt chart"
        description="Timeline of projects, tasks and milestones. Dates are edited from each item."
        titleBadge={<SquadChip squad={active.squad} tribe={active.tribe} />}
      />

      <FilterBar
        path="/gantt"
        params={sp}
        fields={[
          {
            kind: "select",
            name: "roadmapId",
            label: "Roadmap",
            all: "All roadmaps",
            value: roadmapId ?? "",
            clears: ["projectId"],
            className: "w-52",
            options: roadmaps.map((r) => ({ value: r.id, label: r.name })),
          },
          {
            kind: "select",
            name: "projectId",
            label: "Project",
            all: "All projects",
            className: "w-52",
            options: projectList.map((p) => ({ value: p.id, label: p.name })),
          },
        ]}
      />

      {/*
        Dos lecturas del mismo trabajo: el árbol responde "cómo está estructurado
        el proyecto" y la vista por persona "cuánto tiene cada uno a la vez".
      */}
      <div className="mb-3 flex items-center gap-1 text-xs">
        <Button asChild variant={view === "project" ? "secondary" : "ghost"} size="sm">
          <Link href={filterHref("/gantt", sp, { view: "project" })}>
            By project
          </Link>
        </Button>
        <Button asChild variant={view === "person" ? "secondary" : "ghost"} size="sm">
          <Link href={filterHref("/gantt", sp, { view: "person" })}>
            By person
          </Link>
        </Button>
      </div>

      {sinFechas > 0 && (
        // El gráfico omitía en silencio las tareas sin fechas: un quinto del
        // trabajo podía no estar y nada lo decía.
        <p className="mb-3 rounded-md tone-warning px-3 py-2 text-sm">
          {sinFechas === 1
            ? "1 task has no dates and is not shown in the chart."
            : `${sinFechas} tasks have no dates and are not shown in the chart.`}
        </p>
      )}

      {hitLimit(projects) && <TruncationNotice what="projects" />}

      <GanttChart
        rows={view === "person" ? personRows : rows}
        todayYMD={todayYMD}
        dependencies={dependencies}
        sprints={sprints.map((s) => ({
          id: s.id,
          name: s.name,
          start: ymd(s.startDate)!,
          end: ymd(s.endDate)!,
        }))}
      />
    </div>
  );
}
