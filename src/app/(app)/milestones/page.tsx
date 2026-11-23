import type { Metadata } from "next";
import Link from "next/link";
import { Flag, User } from "lucide-react";
import { requireUser } from "@/lib/rbac/session";
import { leads } from "@/lib/rbac/permissions";
import { listMilestones } from "@/modules/milestones/queries";
import { toMilestoneFormValues } from "@/modules/milestones/form-values";
import { listProjects } from "@/modules/projects/queries";
import { listRoadmaps } from "@/modules/roadmaps/queries";
import { listActiveUsers } from "@/modules/users/queries";
import {
  MILESTONE_STATUS_LABELS,
  MILESTONE_STATUS_TONE,
  toOptions,
  type MilestoneStatusName,
} from "@/config/enums";
import { getActiveSquad, resolveDefaultRoadmapId } from "@/lib/squad-context";
import { hasActiveFilters } from "@/lib/filters";
import { SquadChip } from "@/components/shared/squad-chip";
import { PageHeader } from "@/components/shared/page-header";
import { FilterBar } from "@/components/shared/filter-bar";
import { EmptyState } from "@/components/shared/empty-state";
import { EnumBadge } from "@/components/shared/enum-badge";
import { Card } from "@/components/ui/card";
import { CreateMilestoneButton } from "@/components/milestones/create-milestone-button";
import { MilestoneActionsMenu } from "@/components/milestones/milestone-actions-menu";
import { MilestoneDeliverables } from "@/components/milestones/milestone-deliverables";
import { formatDate } from "@/lib/dates";
import type { Option } from "@/modules/projects/form-values";

export const metadata: Metadata = { title: "Milestones" };

const STATUS_OPTIONS = toOptions(MILESTONE_STATUS_LABELS);

type SP = Record<string, string | undefined>;

export default async function MilestonesPage({
  searchParams,
}: {
  searchParams: Promise<SP>;
}) {
  const user = await requireUser();
  // Conducir es del rol; el alcance ya acotó los proyectos de la lista.
  const conduce = leads(user.role);
  const sp = await searchParams;
  const active = await getActiveSquad();
  const roadmapId = await resolveDefaultRoadmapId(active.squadId, sp.roadmapId);

  const [milestones, roadmaps, projects, users] = await Promise.all([
    listMilestones({ roadmapId, projectId: sp.projectId, status: sp.status, squadIds: active.scopeIds }),
    listRoadmaps(active.scopeIds),
    listProjects({ squadIds: active.scopeIds }),
    listActiveUsers(),
  ]);

  const userName = new Map(users.map((u) => [u.id, u.name ?? u.email]));
  /**
   * El selector de filtro acompaña al roadmap elegido; el alta no, que puede
   * apuntar a cualquier proyecto del alcance.
   */
  const projectFilterOptions = projects
    .filter((p) => !roadmapId || p.roadmapId === roadmapId)
    .map((p) => ({ value: p.id, label: p.name }));

  const projectOptions: Option[] = projects
    .filter(() => conduce)
    .map((p) => ({ value: p.id, label: p.name }));
  const userOptions: Option[] = users.map((u) => ({ value: u.id, label: u.name ?? u.email }));

  const canManage = () => conduce;
  const hasFilters = hasActiveFilters(sp, ["roadmapId", "projectId", "status"]);

  return (
    <div>
      <PageHeader
        title="Milestones"
        description="Project milestones and deliverables."
        titleBadge={<SquadChip squad={active.squad} tribe={active.tribe} />}
      >
        {projectOptions.length > 0 && (
          <CreateMilestoneButton projects={projectOptions} users={userOptions} />
        )}
      </PageHeader>

      <FilterBar
        path="/milestones"
        params={sp}
        fields={[
          {
            kind: "select",
            name: "roadmapId",
            label: "Roadmap",
            all: "All roadmaps",
            value: roadmapId ?? "",
            clears: ["projectId"],
            className: "w-44",
            options: roadmaps.map((r) => ({ value: r.id, label: r.name })),
          },
          {
            kind: "select",
            name: "projectId",
            label: "Project",
            all: "All projects",
            className: "w-44",
            options: projectFilterOptions,
          },
          {
            kind: "select",
            name: "status",
            label: "Status",
            all: "Status",
            className: "w-40",
            options: STATUS_OPTIONS,
          },
        ]}
      />

      {milestones.length === 0 ? (
        <EmptyState
          icon={Flag}
          title={hasFilters ? "No results" : "No milestones"}
          description={
            hasFilters
              ? "Try adjusting the filters."
              : "Create milestones to mark the key points of a project."
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {milestones.map((m) => {
            const done = m.deliverables.filter((d) => d.isDone).length;
            return (
              <Card key={m.id} className="flex flex-col p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="mb-1 flex flex-wrap items-center gap-1.5">
                      <EnumBadge value={m.status as MilestoneStatusName} labels={MILESTONE_STATUS_LABELS} tones={MILESTONE_STATUS_TONE} />
                      {m.targetDate && (
                        <span className="text-xs text-muted-foreground">
                          Target: {formatDate(m.targetDate)}
                        </span>
                      )}
                    </div>
                    <h3 className="font-semibold">{m.name}</h3>
                    <Link href={`/projects/${m.project.id}`} className="text-xs text-muted-foreground hover:text-primary hover:underline">
                      {m.project.name}
                    </Link>
                  </div>
                  {canManage() && (
                    <MilestoneActionsMenu
                      id={m.id}
                      projectId={m.projectId}
                      name={m.name}
                      values={toMilestoneFormValues(m)}
                      projects={projectOptions}
                      users={userOptions}
                    />
                  )}
                </div>

                {m.description && (
                  <p className="mt-2 text-sm text-muted-foreground">{m.description}</p>
                )}

                <div className="mt-3 flex items-center gap-3 text-xs text-muted-foreground">
                  {m.ownerId && (
                    <span className="inline-flex items-center gap-1">
                      <User className="size-3.5" /> {userName.get(m.ownerId) ?? "—"}
                    </span>
                  )}
                  <span>
                    Entregables: {done}/{m.deliverables.length}
                  </span>
                </div>

                <div className="mt-3 border-t border-border pt-3">
                  <MilestoneDeliverables
                    milestoneId={m.id}
                    deliverables={m.deliverables.map((d) => ({
                      id: d.id,
                      name: d.name,
                      evidenceUrl: d.evidenceUrl,
                      isDone: d.isDone,
                    }))}
                    canManage={canManage()}
                  />
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
