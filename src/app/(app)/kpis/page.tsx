import type { Metadata } from "next";
import Link from "next/link";
import { Target } from "lucide-react";
import { requireUser } from "@/lib/rbac/session";
import { leads } from "@/lib/rbac/permissions";
import { listKpis } from "@/modules/kpis/queries";
import { toKpiFormValues } from "@/modules/kpis/form-values";
import { listProjects } from "@/modules/projects/queries";
import { listRoadmaps } from "@/modules/roadmaps/queries";
import { listActiveUsers } from "@/modules/users/queries";
import { SEMAPHORE_LABELS, toOptions, type SemaphoreName } from "@/config/enums";
import { getActiveSquad, resolveDefaultRoadmapId } from "@/lib/squad-context";
import { hasActiveFilters } from "@/lib/filters";
import { SquadChip } from "@/components/shared/squad-chip";
import { PageHeader } from "@/components/shared/page-header";
import { FilterBar } from "@/components/shared/filter-bar";
import { EmptyState } from "@/components/shared/empty-state";
import { Semaphore } from "@/components/shared/semaphore";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { CreateKpiButton } from "@/components/kpis/create-kpi-button";
import { KpiActionsMenu } from "@/components/kpis/kpi-actions-menu";
import type { Option } from "@/modules/projects/form-values";

export const metadata: Metadata = { title: "KPIs" };

const SEMAPHORE_OPTIONS = toOptions(SEMAPHORE_LABELS);

type SP = Record<string, string | undefined>;

function fmtValue(v: { toString(): string } | null, unit: string | null): string {
  if (v == null) return "—";
  return unit ? `${v.toString()} ${unit}` : v.toString();
}

export default async function KpisPage({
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

  const [kpis, roadmaps, projects, users] = await Promise.all([
    listKpis({ roadmapId, projectId: sp.projectId, semaphore: sp.semaphore, squadIds: active.scopeIds }),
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
  const hasFilters = hasActiveFilters(sp, ["roadmapId", "projectId", "semaphore"]);

  return (
    <div>
      <PageHeader
        title="Indicators (KPI)"
        description="Per-project indicators with a compliance light."
        titleBadge={<SquadChip squad={active.squad} tribe={active.tribe} />}
      >
        {projectOptions.length > 0 && (
          <CreateKpiButton projects={projectOptions} users={userOptions} />
        )}
      </PageHeader>

      <FilterBar
        path="/kpis"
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
            name: "semaphore",
            label: "Status light",
            all: "Status light",
            className: "w-40",
            options: SEMAPHORE_OPTIONS,
          },
        ]}
      />

      {kpis.length === 0 ? (
        <EmptyState
          icon={Target}
          title={hasFilters ? "No results" : "No indicators"}
          description={
            hasFilters
              ? "Try adjusting the filters."
              : "Define indicators to measure project compliance."
          }
        />
      ) : (
        <Table>
          <THead>
            <TR>
              <TH>Project</TH>
              <TH>Indicator</TH>
              <TH>Actual</TH>
              <TH>Target</TH>
              <TH>Frequency</TH>
              <TH>Status light</TH>
              <TH>Owner</TH>
              <TH></TH>
            </TR>
          </THead>
          <TBody>
            {kpis.map((k) => (
              <TR key={k.id}>
                <TD className="max-w-40">
                  <Link href={`/projects/${k.projectId}`} title={k.project.name} className="block max-w-[200px] truncate text-muted-foreground hover:text-primary hover:underline">
                    {k.project.name}
                  </Link>
                </TD>
                <TD className="font-medium">{k.name}</TD>
                <TD className="whitespace-nowrap">{fmtValue(k.currentValue, k.unit)}</TD>
                <TD className="whitespace-nowrap text-muted-foreground">{fmtValue(k.targetValue, k.unit)}</TD>
                <TD className="whitespace-nowrap text-muted-foreground">{k.frequency ?? "—"}</TD>
                <TD>
                  <Semaphore value={k.semaphore as SemaphoreName} showLabel />
                </TD>
                <TD className="whitespace-nowrap text-muted-foreground">
                  {k.ownerId ? (userName.get(k.ownerId) ?? "—") : "—"}
                </TD>
                <TD>
                  {canManage() && (
                    <KpiActionsMenu
                      id={k.id}
                      projectId={k.projectId}
                      name={k.name}
                      values={toKpiFormValues(k)}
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
