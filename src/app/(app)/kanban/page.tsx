import type { Metadata } from "next";
import { requireUser } from "@/lib/rbac/session";
import { leads } from "@/lib/rbac/permissions";
import { listTasksForBoard } from "@/modules/tasks/queries";
import { subtaskSummary } from "@/lib/business";
import { listProjects } from "@/modules/projects/queries";
import { listRoadmaps } from "@/modules/roadmaps/queries";
import { currentSprint, listSprints } from "@/modules/sprints/queries";
import { listActiveUsers } from "@/modules/users/queries";
import { listTagCatalog } from "@/modules/tags/queries";
import { KANBAN_COLUMNS, type PriorityName } from "@/config/enums";
import { getActiveSquad, resolveDefaultRoadmapId } from "@/lib/squad-context";
import { splitBySquad } from "@/lib/people";
import { sprintOptionLabel } from "@/lib/sprints";
import { hitLimit } from "@/lib/limits";
import { SquadChip } from "@/components/shared/squad-chip";
import { PageHeader } from "@/components/shared/page-header";
import { FilterBar } from "@/components/shared/filter-bar";
import { TruncationNotice } from "@/components/shared/truncation-notice";
import {
  KanbanBoard,
  type KanbanCard,
} from "@/components/kanban/kanban-board";

export const metadata: Metadata = { title: "Kanban" };

type SP = Record<string, string | undefined>;

export default async function KanbanPage({
  searchParams,
}: {
  searchParams: Promise<SP>;
}) {
  const user = await requireUser();
  const sp = await searchParams;
  const conduce = leads(user.role);
  const active = await getActiveSquad();
  const roadmapId = await resolveDefaultRoadmapId(active.squadId, sp.roadmapId);

  const sprints = await listSprints();
  // Sin elección explícita se arranca en el sprint en curso; si hoy no cae
  // dentro de ninguno (o todavía no se importó ninguno), se muestra todo.
  const sprintFilter = sp.sprint ?? currentSprint(sprints)?.id ?? "all";

  const [tasks, roadmaps, projects, users, tags] = await Promise.all([
    listTasksForBoard({
      roadmapId,
      projectId: sp.projectId,
      squadIds: active.scopeIds,
      sprint: sprintFilter,
      assignee: sp.assignee,
      tag: sp.tag,
    }),
    listRoadmaps(active.scopeIds),
    listProjects({ squadIds: active.scopeIds, roadmapId }),
    listActiveUsers(),
    listTagCatalog(active.scopeIds),
  ]);

  const cards: KanbanCard[] = tasks.map((t) => {
    const owner = t.assignees.find((a) => a.isOwner);
    const assigneeIds = t.assignees.map((a) => a.userId);
    return {
      id: t.id,
      code: t.code,
      tags: t.tags.map((x) => x.tag),
      title: t.title,
      status: t.status,
      priority: t.priority as PriorityName,
      dueDate: t.dueDate ? t.dueDate.toISOString() : null,
      projectId: t.projectId,
      projectName: t.project.name,
      ownerName: owner ? (owner.user.name ?? owner.user.email) : null,
      blockerReason: t.blockers[0]?.description ?? null,
      collaboratorNames: t.assignees
        .filter((a) => !a.isOwner)
        .map((a) => a.user.name ?? a.user.email),
      /*
        Mover una tarjeta es cambiarle el estado a la tarea. Lo puede quien
        conduce y lo puede quien la tiene asignada: el resto mira el tablero.
      */
      canMove: conduce || assigneeIds.includes(user.id),
      subtasks: subtaskSummary(t.subtasks),
      // Sólo interesa si difiere de lo que dicen las subtareas.
      declaredProgress:
        t.progressManual && t.progress !== t.derivedProgress ? t.progress : null,
    };
  });

  const roadmapSquad = roadmaps.find((r) => r.id === roadmapId)?.squad ?? null;
  const people = splitBySquad(users, roadmapSquad?.id ?? active.squadId);

  const userOptions = users.map((u) => ({
    value: u.id,
    label: u.name ?? u.email,
  }));

  return (
    <div>
      <PageHeader
        title="Kanban board"
        description="Drag the cards to change status (saved automatically)."
        titleBadge={<SquadChip squad={active.squad} tribe={active.tribe} />}
      />

      <FilterBar
        path="/kanban"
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
            /*
              Varios sprints a la vez. La pregunta de una transición —«qué me
              quedó del 18 y qué entra en el 19»— no se contesta con un solo
              valor: había que mirarlos por separado y sumar de memoria.

              El «backlog» queda entre las opciones tildables, arriba, porque
              junto con un sprint es una unión legítima: lo que cierra más lo
              que todavía no se ubicó.
            */
            kind: "multi",
            name: "sprint",
            label: "Sprint",
            value: sprintFilter,
            all: "All sprints",
            className: "w-56",
            pinned: [{ value: "backlog", label: "Backlog without sprint" }],
            options: sprints.map((s) => ({
              value: s.id,
              label: sprintOptionLabel(s),
            })),
          },
          {
            kind: "select",
            name: "projectId",
            label: "Project",
            all: "All projects",
            className: "w-52",
            options: projects.map((p) => ({ value: p.id, label: p.name })),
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
                  className: "w-44",
                  options: tags.map((t) => ({ value: t.slug, label: t.name })),
                },
              ]
            : []),
          {
            kind: "person",
            name: "assignee",
            label: "Owner",
            all: "All owners",
            className: "w-52",
            membersLabel: people.squadLabel(roadmapSquad?.name ?? active.squad?.name),
            members: people.members,
            others: people.others,
            /*
              "No owner" es una opción de primera clase: es la mitad del
              tablero, y sin poder aislarla no hay forma de repartir ese trabajo.
            */
            pinned: [{ value: "none", label: "No owner" }],
          },
        ]}
      />

      {hitLimit(tasks) && <TruncationNotice what="tarjetas" />}

      <KanbanBoard
        columns={[...KANBAN_COLUMNS]}
        cards={cards}
        users={userOptions}
      />
    </div>
  );
}
