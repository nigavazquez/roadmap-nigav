import type { Metadata } from "next";
import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { requireUser } from "@/lib/rbac/session";
import { leads } from "@/lib/rbac/permissions";
import { listRisks } from "@/modules/risks/queries";
import { toRiskFormValues } from "@/modules/risks/form-values";
import { listProjects } from "@/modules/projects/queries";
import { listRoadmaps } from "@/modules/roadmaps/queries";
import { listActiveUsers } from "@/modules/users/queries";
import {
  RISK_FACTOR_LABELS,
  RISK_LEVEL_LABELS,
  RISK_LEVEL_TONE,
  RISK_STATUS_LABELS,
  RISK_STATUS_TONE,
  toOptions,
  type RiskFactorName,
  type RiskLevelName,
  type RiskStatusName,
} from "@/config/enums";
import { getActiveSquad, resolveDefaultRoadmapId } from "@/lib/squad-context";
import { hasActiveFilters } from "@/lib/filters";
import { SquadChip } from "@/components/shared/squad-chip";
import { PageHeader } from "@/components/shared/page-header";
import { FilterBar } from "@/components/shared/filter-bar";
import { EmptyState } from "@/components/shared/empty-state";
import { EnumBadge } from "@/components/shared/enum-badge";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { CreateRiskButton } from "@/components/risks/create-risk-button";
import { RiskActionsMenu } from "@/components/risks/risk-actions-menu";
import { formatDate } from "@/lib/dates";
import type { Option } from "@/modules/projects/form-values";

export const metadata: Metadata = { title: "Risks" };

const LEVEL_OPTIONS = toOptions(RISK_LEVEL_LABELS);
const STATUS_OPTIONS = toOptions(RISK_STATUS_LABELS);

type SP = Record<string, string | undefined>;

export default async function RisksPage({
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

  const [risks, roadmaps, projects, users] = await Promise.all([
    listRisks({
      roadmapId,
      projectId: sp.projectId,
      level: sp.level,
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
    .filter(() => conduce)
    .map((p) => ({ value: p.id, label: p.name }));
  const userOptions: Option[] = users.map((u) => ({
    value: u.id,
    label: u.name ?? u.email,
  }));

  const canManage = () => conduce;
  const hasFilters = hasActiveFilters(sp, ["roadmapId", "projectId", "level", "status"]);

  return (
    <div>
      <PageHeader
        title="Risks"
        description="Risk register with a calculated level (probability × impact)."
        titleBadge={<SquadChip squad={active.squad} tribe={active.tribe} />}
      >
        {projectOptions.length > 0 && (
          <CreateRiskButton projects={projectOptions} users={userOptions} />
        )}
      </PageHeader>

      <FilterBar
        path="/risks"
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
            name: "level",
            label: "Nivel",
            all: "Nivel",
            className: "w-32",
            options: LEVEL_OPTIONS,
          },
          {
            kind: "select",
            name: "status",
            label: "Status",
            all: "Status",
            className: "w-36",
            options: STATUS_OPTIONS,
          },
        ]}
      />

      {risks.length === 0 ? (
        <EmptyState
          icon={TriangleAlert}
          title={hasFilters ? "No results" : "No risks recorded"}
          description={
            hasFilters
              ? "Try adjusting the filters."
              : "Record project risks to keep track of them."
          }
        />
      ) : (
        <Table>
          <THead>
            <TR>
              <TH>Project</TH>
              <TH>Risk</TH>
              <TH>Prob.</TH>
              <TH>Impact</TH>
              <TH>Level</TH>
              <TH>Status</TH>
              <TH>Target date</TH>
              <TH>Owner</TH>
              <TH></TH>
            </TR>
          </THead>
          <TBody>
            {risks.map((r) => (
              <TR key={r.id}>
                <TD className="max-w-40">
                  <Link href={`/projects/${r.projectId}`} title={r.project.name} className="block max-w-[200px] truncate text-muted-foreground hover:text-primary hover:underline">
                    {r.project.name}
                  </Link>
                </TD>
                <TD className="max-w-64 font-medium">{r.title}</TD>
                <TD className="whitespace-nowrap text-muted-foreground">
                  {RISK_FACTOR_LABELS[r.probability as RiskFactorName]}
                </TD>
                <TD className="whitespace-nowrap text-muted-foreground">
                  {RISK_FACTOR_LABELS[r.impact as RiskFactorName]}
                </TD>
                <TD>
                  <EnumBadge value={r.level as RiskLevelName} labels={RISK_LEVEL_LABELS} tones={RISK_LEVEL_TONE} />
                </TD>
                <TD>
                  <EnumBadge value={r.status as RiskStatusName} labels={RISK_STATUS_LABELS} tones={RISK_STATUS_TONE} />
                </TD>
                <TD className="whitespace-nowrap text-muted-foreground">
                  {formatDate(r.targetDate)}
                </TD>
                <TD className="whitespace-nowrap text-muted-foreground">
                  {r.ownerId ? (userName.get(r.ownerId) ?? "—") : "—"}
                </TD>
                <TD>
                  {canManage() && (
                    <RiskActionsMenu
                      id={r.id}
                      projectId={r.projectId}
                      title={r.title}
                      values={toRiskFormValues(r)}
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
