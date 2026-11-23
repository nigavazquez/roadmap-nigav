import type { Metadata } from "next";
import { CalendarRange, FolderKanban, Tag, User } from "lucide-react";
import { requireUser } from "@/lib/rbac/session";
import { can } from "@/lib/rbac/permissions";
import {
  listProjects,
} from "@/modules/projects/queries";
import { listRoadmaps } from "@/modules/roadmaps/queries";
import { getActiveSquad, resolveDefaultRoadmapId } from "@/lib/squad-context";
import { SquadChip } from "@/components/shared/squad-chip";
import { listActiveUsers } from "@/modules/users/queries";
import { listCategories } from "@/modules/categories/queries";
import { toProjectFormValues, type ProjectFormOptions } from "@/modules/projects/form-values";
import { templateOptionsByRoadmap } from "@/modules/process-templates/queries";
import {
  PRIORITY_LABELS,
  PROJECT_STATUS_LABELS,
  PROJECT_STATUS_TONE,
  toOptions,
  type PriorityName,
  type ProjectStatusName,
} from "@/config/enums";
import { PageHeader } from "@/components/shared/page-header";
import { FilterBar } from "@/components/shared/filter-bar";
import { EmptyState } from "@/components/shared/empty-state";
import { hasActiveFilters } from "@/lib/filters";
import { EnumBadge } from "@/components/shared/enum-badge";
import { CreateProjectButton } from "@/components/projects/create-project-button";
import { ProjectActionsMenu } from "@/components/projects/project-actions-menu";
import { ExportMenu } from "@/components/exports/export-menu";
import { PriorityMark } from "@/components/shared/priority-mark";
import { commitPeriodLabel, commitPeriodOptions } from "@/lib/business";

import { WorkCard } from "@/components/shared/work-card";
export const metadata: Metadata = { title: "Projects" };

const STATUS_OPTIONS = toOptions(PROJECT_STATUS_LABELS);
const PRIORITY_OPTIONS = toOptions(PRIORITY_LABELS);

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{
    roadmapId?: string;
    status?: string;
    priority?: string;
    q?: string;
    commit?: string;
  }>;
}) {
  const user = await requireUser();
  const sp = await searchParams;
  const active = await getActiveSquad();
  const roadmapId = await resolveDefaultRoadmapId(active.squadId, sp.roadmapId);

  const [projects, roadmaps, users, categories] = await Promise.all([
    listProjects({
      roadmapId,
      status: sp.status,
      priority: sp.priority,
      q: sp.q,
      commit: sp.commit,
      squadIds: active.scopeIds,
    }),
    listRoadmaps(active.scopeIds),
    listActiveUsers(),
    listCategories(),
  ]);
  // Sale del rol, no de figurar en la ficha de cada proyecto, y se pregunta por
  // la acción: es lo mismo que evalúa el servidor.
  const rol = { globalRole: user.role };
  const canCreate = can("project:create", rol);
  const canEdit = can("project:update", rol);
  const canDelete = can("project:delete", rol);
  // Qué proceso se le puede ofrecer a un proyecto de cada roadmap. Los que no
  // aparecen son roadmaps cuya tribu no tiene catálogo, y ahí el formulario no
  // muestra nada nuevo.
  const templates = await templateOptionsByRoadmap(roadmaps.map((r) => r.id));
  const options: ProjectFormOptions = {
    roadmaps: roadmaps.map((r) => ({
      value: r.id,
      label: `${r.name} (${r.quarter} ${r.year})`,
    })),
    users: users.map((u) => ({ value: u.id, label: u.name ?? u.email })),
    categories: categories.map((c) => ({ value: c.id, label: c.name })),
    templates,
  };

  const hasFilters = hasActiveFilters(sp, [
    "q",
    "roadmapId",
    "status",
    "priority",
    "commit",
  ]);

  return (
    <div>
      <PageHeader
        title="Projects"
        description="Roadmap initiatives with status, priority, team and progress."
        titleBadge={<SquadChip squad={active.squad} tribe={active.tribe} />}
      >
        {/* El alcance no viaja: lo resuelve la ruta desde la sesión. */}
        <ExportMenu
          dataset="projects"
          query={new URLSearchParams(
            Object.fromEntries(
              Object.entries({
                roadmapId: sp.roadmapId,
              }).filter(([, v]) => v)
            ) as Record<string, string>
          ).toString()}
        />
        {canCreate && <CreateProjectButton options={options} />}
      </PageHeader>

      <FilterBar
        className="mb-6 gap-3"
        path="/projects"
        params={sp}
        fields={[
          {
            kind: "search",
            name: "q",
            label: "Search project",
            placeholder: "Search by name or description…",
            className: "min-w-56",
          },
          {
            kind: "select",
            name: "roadmapId",
            label: "Roadmap",
            all: "All roadmaps",
            value: roadmapId ?? "",
            className: "w-48",
            options: options.roadmaps,
          },
          {
            kind: "select",
            name: "status",
            label: "Status",
            all: "All statuses",
            className: "w-40",
            options: STATUS_OPTIONS,
          },
          {
            kind: "select",
            name: "priority",
            label: "Priority",
            all: "Any priority",
            className: "w-36",
            options: PRIORITY_OPTIONS,
          },
          {
            kind: "select",
            name: "commit",
            label: "Commitment",
            all: "Any period",
            className: "w-36",
            options: [
              { value: "none", label: "No period" },
              ...commitPeriodOptions(new Date(), sp.commit),
            ],
          },
        ]}
      />

      {projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title={hasFilters ? "No results" : "No projects yet"}
          description={
            hasFilters
              ? "Try adjusting the search filters."
              : canCreate
                ? "Create the first project to get started."
                : "Once projects are created, they will show up here."
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {projects.map((p) => {
            return (
              <WorkCard
                key={p.id}
                href={`/projects/${p.id}`}
                title={p.name}
                progress={p.progress}
                badges={
                  <>
                    <PriorityMark value={p.priority as PriorityName} />
                    <EnumBadge
                      value={p.status as ProjectStatusName}
                      labels={PROJECT_STATUS_LABELS}
                      tones={PROJECT_STATUS_TONE}
                    />
                  </>
                }
                subtitle={p.roadmap.name}
                actions={
                  canEdit && (
                    <ProjectActionsMenu
                      id={p.id}
                      name={p.name}
                      values={toProjectFormValues(p)}
                      options={options}
                      canDelete={canDelete}
                    />
                  )
                }
                meta={[
                  {
                    icon: FolderKanban,
                    text: `${p._count.tasks} ${p._count.tasks === 1 ? "task" : "tasks"}`,
                  },
                  {
                    icon: User,
                    text: p.owner ? (p.owner.name ?? p.owner.email) : null,
                    title: "Owner",
                  },
                  {
                    icon: Tag,
                    text: p.category?.name ?? null,
                    title: "Category",
                  },
                  {
                    icon: CalendarRange,
                    text:
                      p.commitKind && p.commitStart
                        ? commitPeriodLabel(p.commitKind, p.commitStart)
                        : null,
                    title: "Commitment period",
                  },
                ]}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
