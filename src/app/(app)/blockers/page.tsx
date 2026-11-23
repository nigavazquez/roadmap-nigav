import type { Metadata } from "next";
import Link from "next/link";
import { Ban } from "lucide-react";
import { requireUser } from "@/lib/rbac/session";
import { can } from "@/lib/rbac/permissions";
import { listBlockers } from "@/modules/blockers/queries";
import { toBlockerFormValues } from "@/modules/blockers/form-values";
import {
  listProjects,
} from "@/modules/projects/queries";
import { listRoadmaps } from "@/modules/roadmaps/queries";
import { listActiveUsers } from "@/modules/users/queries";
import {
  BLOCKER_STATUS_LABELS,
  BLOCKER_STATUS_TONE,
  toOptions,
  type BlockerStatusName,
} from "@/config/enums";
import { getActiveSquad, resolveDefaultRoadmapId } from "@/lib/squad-context";
import { hasActiveFilters } from "@/lib/filters";
import { SquadChip } from "@/components/shared/squad-chip";
import { PageHeader } from "@/components/shared/page-header";
import { FilterBar } from "@/components/shared/filter-bar";
import { EmptyState } from "@/components/shared/empty-state";
import { EnumBadge } from "@/components/shared/enum-badge";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { CreateBlockerButton } from "@/components/blockers/create-blocker-button";
import { BlockerActionsMenu } from "@/components/blockers/blocker-actions-menu";
import { formatDate } from "@/lib/dates";
import type { Option } from "@/modules/projects/form-values";

export const metadata: Metadata = { title: "Blockers" };

const STATUS_OPTIONS = toOptions(BLOCKER_STATUS_LABELS);

type SP = Record<string, string | undefined>;

export default async function BlockersPage({
  searchParams,
}: {
  searchParams: Promise<SP>;
}) {
  const user = await requireUser();
  // Marcar un bloqueo es parte de trabajar: alcanza con ser Developer.
  const puedeBloquear = can("blocker:manage", { globalRole: user.role });
  const sp = await searchParams;
  const active = await getActiveSquad();
  const roadmapId = await resolveDefaultRoadmapId(active.squadId, sp.roadmapId);

  const [blockers, roadmaps, projects, users] = await Promise.all([
    listBlockers({
      roadmapId,
      projectId: sp.projectId,
      status: sp.status,
      squadIds: active.scopeIds,
    }),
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
    .filter(() => puedeBloquear)
    .map((p) => ({ value: p.id, label: p.name }));
  const userOptions: Option[] = users.map((u) => ({
    value: u.id,
    label: u.name ?? u.email,
  }));

  const canManage = (projectId: string | null) =>
    Boolean(projectId) && puedeBloquear;
  const hasFilters = hasActiveFilters(sp, ["roadmapId", "projectId", "status"]);

  return (
    <div>
      <PageHeader
        title="Blockers"
        description="Impediments holding back project progress."
        titleBadge={<SquadChip squad={active.squad} tribe={active.tribe} />}
      >
        {projectOptions.length > 0 && (
          <CreateBlockerButton projects={projectOptions} users={userOptions} />
        )}
      </PageHeader>

      <FilterBar
        path="/blockers"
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

      {blockers.length === 0 ? (
        <EmptyState
          icon={Ban}
          title={hasFilters ? "No results" : "No blockers"}
          description={
            hasFilters
              ? "Try adjusting the filters."
              : "Once blockers are recorded, they will show up here."
          }
        />
      ) : (
        <Table>
          <THead>
            <TR>
              <TH>Project</TH>
              <TH>Description</TH>
              <TH>Status</TH>
              <TH>Owner</TH>
              <TH>Detected</TH>
              <TH>Exp. resolution</TH>
              <TH></TH>
            </TR>
          </THead>
          <TBody>
            {blockers.map((b) => (
              <TR key={b.id}>
                <TD className="max-w-40">
                  {b.project ? (
                    <Link href={`/projects/${b.project.id}`} title={b.project.name} className="block max-w-[200px] truncate text-muted-foreground hover:text-primary hover:underline">
                      {b.project.name}
                    </Link>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TD>
                <TD className="max-w-72">
                  <span className="line-clamp-2">{b.description}</span>
                </TD>
                <TD>
                  <EnumBadge value={b.status as BlockerStatusName} labels={BLOCKER_STATUS_LABELS} tones={BLOCKER_STATUS_TONE} />
                </TD>
                <TD className="whitespace-nowrap text-muted-foreground">
                  {b.ownerId ? (userName.get(b.ownerId) ?? "—") : "—"}
                </TD>
                <TD className="whitespace-nowrap text-muted-foreground">
                  {formatDate(b.detectedAt)}
                </TD>
                <TD className="whitespace-nowrap text-muted-foreground">
                  {formatDate(b.expectedResolutionAt)}
                </TD>
                <TD>
                  {canManage(b.projectId) && (
                    <BlockerActionsMenu
                      id={b.id}
                      projectId={b.projectId!}
                      values={toBlockerFormValues(b)}
                      projects={projectOptions}
                      users={userOptions}
                    />
                  )}
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
    </div>
  );
}
