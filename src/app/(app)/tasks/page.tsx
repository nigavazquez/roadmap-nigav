import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDown, ArrowUp, ListTodo } from "lucide-react";
import { requireUser } from "@/lib/rbac/session";
import { listTasksPaged, type TaskListParams } from "@/modules/tasks/queries";
import { listRoadmaps } from "@/modules/roadmaps/queries";
import { listProjects } from "@/modules/projects/queries";
import { getActiveSquad, resolveDefaultRoadmapId } from "@/lib/squad-context";
import { SquadChip } from "@/components/shared/squad-chip";
import { listActiveUsers } from "@/modules/users/queries";
import { listSprints } from "@/modules/sprints/queries";
import { listTagCatalog } from "@/modules/tags/queries";
import { listProjectPhases } from "@/modules/phases/queries";
import {
  PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  TASK_STATUS_TONE,
  toOptions,
  type PriorityName,
  type TaskStatusName,
} from "@/config/enums";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { EnumBadge } from "@/components/shared/enum-badge";
import { FilterBar } from "@/components/shared/filter-bar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { ExportMenu } from "@/components/exports/export-menu";
import { filterHref, hasActiveFilters } from "@/lib/filters";
import { splitBySquad } from "@/lib/people";
import { sprintOptionLabel } from "@/lib/sprints";
import { formatDate, daysUntil } from "@/lib/dates";
import { getDueStatus } from "@/lib/business";
import { formatHours } from "@/lib/utils";
import { TaskDetailLink } from "@/components/tasks/task-detail-link";
import { TagChips } from "@/components/tasks/task-tags";
import { PriorityMark } from "@/components/shared/priority-mark";

export const metadata: Metadata = { title: "Tasks" };

const STATUS_OPTIONS = toOptions(TASK_STATUS_LABELS);
const PRIORITY_OPTIONS = toOptions(PRIORITY_LABELS);

/**
 * Atrasada va en ámbar y no en rojo: en el Kanban el rojo significa bloqueada,
 * y dos significados para el mismo color se pisan.
 */
const DUE_TEXT_TONE = {
  overdue: "text-[var(--tone-warning-fg)] font-medium",
  due_soon: "text-[var(--sem-yellow)] font-medium",
  on_track: "",
} as const;

type SP = Record<string, string | undefined>;

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<SP>;
}) {
  await requireUser();
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const active = await getActiveSquad();
  const roadmapId = await resolveDefaultRoadmapId(active.squadId, sp.roadmapId);

  const params: TaskListParams = {
    q: sp.q,
    roadmapId,
    projectId: sp.projectId,
    status: sp.status,
    priority: sp.priority,
    ownerId: sp.ownerId,
    overdue: sp.overdue === "1",
    unassigned: sp.unassigned === "1",
    phaseId: sp.phaseId,
    sprint: sp.sprint,
    noPhase: sp.noPhase === "1",
    tag: sp.tag,
    sort: sp.sort,
    dir: sp.dir === "desc" ? "desc" : "asc",
    page,
    squadIds: active.scopeIds,
  };

  const [data, roadmaps, projects, users, sprints, tags] = await Promise.all([
    listTasksPaged(params),
    listRoadmaps(active.scopeIds),
    listProjects({ squadIds: active.scopeIds, roadmapId }),
    listActiveUsers(),
    listSprints(),
    listTagCatalog(active.scopeIds),
  ]);

  // El selector de fase sólo tiene sentido con un proyecto elegido: los nombres
  // de fase se repiten entre proyectos y una lista global sería ambigua.
  const phases = sp.projectId ? await listProjectPhases(sp.projectId) : [];

  const withParams = (overrides: SP) => filterHref("/tasks", sp, overrides);
  const sortHref = (col: string) => {
    const nextDir = sp.sort === col && sp.dir !== "desc" ? "desc" : "asc";
    return withParams({ sort: col, dir: nextDir, page: undefined });
  };
  const sortIcon = (col: string) =>
    sp.sort === col ? (
      sp.dir === "desc" ? (
        <ArrowDown className="inline size-3" />
      ) : (
        <ArrowUp className="inline size-3" />
      )
    ) : null;

  /**
   * El selector de responsable muestra al squad del roadmap y deja al resto
   * detrás de la búsqueda: la lista corta es la que se usa todos los días, y
   * la larga sigue estando para el trabajo que cruza equipos. Sin roadmap
   * elegido manda el squad del selector de arriba; sin ninguno de los dos no
   * hay a quién priorizar y se muestran todos.
   */
  const roadmapSquad = roadmaps.find((r) => r.id === roadmapId)?.squad ?? null;
  const people = splitBySquad(users, roadmapSquad?.id ?? active.squadId);

  const hasFilters = hasActiveFilters(sp, [
    "q",
    "roadmapId",
    "projectId",
    "status",
    "priority",
    "ownerId",
    "overdue",
    "unassigned",
    "phaseId",
    "sprint",
    "noPhase",
    "tag",
  ]);

  return (
    <div>
      <PageHeader
        title="Tasks"
        description="All tasks with filters, due dates and progress."
        titleBadge={<SquadChip squad={active.squad} tribe={active.tribe} />}
      >
        {/* El alcance no viaja: lo resuelve la ruta desde la sesión. */}
        <ExportMenu
          dataset="tasks"
          query={new URLSearchParams(
            Object.fromEntries(
              Object.entries({
                roadmapId: sp.roadmapId,
                projectId: sp.projectId,
              }).filter(([, v]) => v)
            ) as Record<string, string>
          ).toString()}
        />
      </PageHeader>

      <FilterBar
        path="/tasks"
        params={sp}
        fields={[
          {
            kind: "search",
            name: "q",
            label: "Search task",
            placeholder: "Search task…",
          },
          {
            kind: "select",
            name: "roadmapId",
            label: "Roadmap",
            all: "All roadmaps",
            value: roadmapId ?? "",
            // El proyecto elegido puede no ser de este roadmap, y la fase es del proyecto.
            clears: ["projectId", "phaseId"],
            className: "w-44",
            options: roadmaps.map((r) => ({ value: r.id, label: r.name })),
          },
          {
            kind: "select",
            name: "projectId",
            label: "Project",
            all: "All projects",
            clears: ["phaseId"],
            className: "w-44",
            options: projects.map((p) => ({ value: p.id, label: p.name })),
          },
          // La fase sólo aparece con un proyecto elegido: los nombres se repiten
          // entre proyectos y una lista global sería ambigua.
          ...(phases.length > 0
            ? [
                {
                  kind: "select" as const,
                  name: "phaseId",
                  label: "Phase",
                  all: "All phases",
                  className: "w-40",
                  options: phases.map((ph) => ({ value: ph.id, label: ph.name })),
                },
              ]
            : []),
          {
            kind: "select",
            name: "sprint",
            label: "Sprint",
            all: "All sprints",
            className: "w-56",
            options: [
              ...sprints.map((s) => ({
                value: s.id,
                label: sprintOptionLabel(s),
              })),
              { value: "backlog", label: "Backlog without sprint" },
            ],
          },
          {
            kind: "select",
            name: "status",
            label: "Status",
            all: "Status",
            className: "w-36",
            options: STATUS_OPTIONS,
          },
          {
            kind: "select",
            name: "priority",
            label: "Priority",
            all: "Priority",
            className: "w-32",
            options: PRIORITY_OPTIONS,
          },
          // Sólo aparece si hay etiquetas: un selector vacío ocupa lugar y no
          // hace nada, y el catálogo arranca vacío en cada squad.
          ...(tags.length > 0
            ? [
                {
                  kind: "select" as const,
                  name: "tag",
                  label: "Tag",
                  all: "Any tag",
                  className: "w-40",
                  options: tags.map((t) => ({ value: t.slug, label: t.name })),
                },
              ]
            : []),
          {
            kind: "person",
            name: "ownerId",
            label: "Owner",
            all: "Any owner",
            className: "w-44",
            membersLabel: people.squadLabel(roadmapSquad?.name ?? active.squad?.name),
            members: people.members,
            others: people.others,
          },
          { kind: "toggle", name: "overdue", label: "Overdue" },
          { kind: "toggle", name: "unassigned", label: "No owner" },
          // Atajo para encontrar la deuda de tareas sin fase y reubicarlas.
          { kind: "toggle", name: "noPhase", label: "No phase" },
        ]}
      />

      {data.items.length === 0 ? (
        <EmptyState
          icon={ListTodo}
          title={hasFilters ? "No results" : "No tasks"}
          description={
            hasFilters
              ? "Try adjusting the filters."
              : "Project tasks will show up here."
          }
        />
      ) : (
        <>
          <Table>
            <THead>
              <TR>
                {/*
                  Primera columna: cuando alguien busca «la PLAT-12» va al
                  borde izquierdo, no a la mitad de la tabla. Muestra el código
                  propio, que toda tarea tiene; el número de ADO era de las
                  importadas nada más, y dejaba la celda con una raya en todo lo
                  que nace acá.
                */}
                <TH title="Task code: the project key and its number">
                  #
                </TH>
                <TH>Project</TH>
                <TH>Phase</TH>
                <TH>
                  <Link href={sortHref("title")} className="hover:text-foreground">
                    Task {sortIcon("title")}
                  </Link>
                </TH>
                <TH>Sprint</TH>
                <TH>Owner</TH>
                <TH className="text-right">Est.</TH>
                <TH>
                  <Link href={sortHref("priority")} className="hover:text-foreground">
                    Priority {sortIcon("priority")}
                  </Link>
                </TH>
                <TH>
                  <Link href={sortHref("status")} className="hover:text-foreground">
                    Status {sortIcon("status")}
                  </Link>
                </TH>
                <TH>
                  <Link href={sortHref("dueDate")} className="hover:text-foreground">
                    Deadline {sortIcon("dueDate")}
                  </Link>
                </TH>
                <TH>
                  <Link href={sortHref("progress")} className="hover:text-foreground">
                    Progress {sortIcon("progress")}
                  </Link>
                </TH>
                <TH>Days</TH>
              </TR>
            </THead>
            <TBody>
              {data.items.map((t) => {
                const owner = t.assignees[0]?.user;
                const completed = t.status === "COMPLETED";
                const due = getDueStatus(t.dueDate, completed);
                const days = daysUntil(t.dueDate);
                return (
                  <TR key={t.id}>
                    <TD className="whitespace-nowrap font-mono text-xs text-muted-foreground">
                      {t.code ?? "—"}
                    </TD>
                    <TD>
                      <Link
                        href={`/projects/${t.projectId}`}
                        title={t.project.name}
                        className="block max-w-[180px] truncate text-muted-foreground hover:text-primary hover:underline"
                      >
                        {t.project.name}
                      </Link>
                    </TD>
                    <TD className="whitespace-nowrap text-xs text-muted-foreground">
                      <span className="block max-w-[140px] truncate" title={t.phase?.name ?? ""}>
                        {t.phase?.name ?? "—"}
                      </span>
                    </TD>
                    <TD>
                      {/* El título abre el detalle, igual que en el listado del
                          proyecto y en el Kanban. */}
                      <TaskDetailLink
                        taskId={t.id}
                        title={t.title}
                        completed={completed}
                        parentTitle={t.parent?.title ?? null}
                        blockerReason={t.blockers[0]?.description ?? null}
                      />
                      {/*
                        Debajo del título y no en su propia columna: son de
                        largo variable y con doce columnas ya cargadas una
                        columna más las dejaría en una tira ilegible.
                      */}
                      <TagChips
                        tags={t.tags.map((x) => x.tag)}
                        max={3}
                        className="mt-1 flex flex-wrap items-center gap-1"
                      />
                    </TD>
                    <TD className="whitespace-nowrap text-xs text-muted-foreground">
                      {t.sprint?.name ?? "—"}
                    </TD>
                    <TD className="whitespace-nowrap text-muted-foreground">
                      {owner ? (owner.name ?? owner.email) : "—"}
                    </TD>
                    <TD className="whitespace-nowrap text-right tabular-nums text-muted-foreground">
                      {t.estimatedHours != null ? formatHours(Number(t.estimatedHours)) : "—"}
                    </TD>
                    <TD>
                      <PriorityMark value={t.priority as PriorityName} />
                    </TD>
                    <TD>
                      <EnumBadge value={t.status as TaskStatusName} labels={TASK_STATUS_LABELS} tones={TASK_STATUS_TONE} />
                    </TD>
                    <TD className={`whitespace-nowrap ${due ? DUE_TEXT_TONE[due] : ""}`}>
                      {formatDate(t.dueDate)}
                    </TD>
                    <TD>
                      <div className="flex items-center gap-2">
                        <div className="w-16">
                          <Progress value={t.progress} />
                        </div>
                        <span className="tabular-nums text-xs text-muted-foreground">
                          {t.progress}%
                        </span>
                      </div>
                    </TD>
                    <TD className="whitespace-nowrap">
                      {completed || days == null ? (
                        <span className="text-muted-foreground">—</span>
                      ) : days < 0 ? (
                        // Ámbar, no rojo: el rojo significa bloqueada.
                        <Badge tone="warning">{Math.abs(days)} d overdue</Badge>
                      ) : due === "due_soon" ? (
                        <Badge tone="neutral">{days} d</Badge>
                      ) : (
                        <span className="text-muted-foreground">{days} d</span>
                      )}
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>

          <div className="mt-4 flex items-center justify-between text-sm">
            <span className="text-muted-foreground">
              {data.total} {data.total === 1 ? "task" : "tasks"} · page{" "}
              {data.page} de {data.totalPages}
            </span>
            <div className="flex gap-2">
              {data.page <= 1 ? (
                <Button variant="outline" size="sm" disabled>
                  Previous
                </Button>
              ) : (
                <Button asChild variant="outline" size="sm">
                  <Link href={withParams({ page: String(data.page - 1) })}>
                    Previous
                  </Link>
                </Button>
              )}
              {data.page >= data.totalPages ? (
                <Button variant="outline" size="sm" disabled>
                  Next
                </Button>
              ) : (
                <Button asChild variant="outline" size="sm">
                  <Link href={withParams({ page: String(data.page + 1) })}>
                    Next
                  </Link>
                </Button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
