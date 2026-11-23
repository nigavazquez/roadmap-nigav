import type { Metadata } from "next";
import { CalendarRange, FolderKanban, Map, User, Wallet } from "lucide-react";
import { requireUser } from "@/lib/rbac/session";
import { leads } from "@/lib/rbac/permissions";
import { listRoadmaps } from "@/modules/roadmaps/queries";
import { listSquadOptions } from "@/modules/squads/queries";
import { getActiveSquad } from "@/lib/squad-context";
import { SquadChip } from "@/components/shared/squad-chip";
import { toRoadmapFormValues } from "@/modules/roadmaps/form-values";
import {
  ROADMAP_STATUS_LABELS,
  ROADMAP_STATUS_TONE,
  type RoadmapStatusName,
} from "@/config/enums";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { EnumBadge } from "@/components/shared/enum-badge";
import { Badge } from "@/components/ui/badge";
import { CreateRoadmapButton } from "@/components/roadmaps/create-roadmap-button";
import { RoadmapActionsMenu } from "@/components/roadmaps/roadmap-actions-menu";
import { formatDate } from "@/lib/dates";
import { formatCurrency } from "@/lib/utils";

import { WorkCard } from "@/components/shared/work-card";
export const metadata: Metadata = { title: "Roadmaps" };

export default async function RoadmapsPage() {
  const user = await requireUser();
  const active = await getActiveSquad();
  const [roadmaps, squadOptions] = await Promise.all([
    listRoadmaps(active.scopeIds),
    listSquadOptions(),
  ]);
  // Conducir roadmaps es del rol; el alcance ya acotó cuáles se ven.
  const canManage = leads(user.role);

  return (
    <div>
      <PageHeader
        title="Roadmaps"
        description="Initiative planning by squad, quarter and year."
        titleBadge={<SquadChip squad={active.squad} tribe={active.tribe} />}
      >
        {canManage && <CreateRoadmapButton squadOptions={squadOptions} />}
      </PageHeader>

      {roadmaps.length === 0 ? (
        <EmptyState
          icon={Map}
          title="No roadmaps yet"
          description={
            canManage
              ? "Create the first roadmap to start planning initiatives."
              : "Once an administrator creates a roadmap, it will show up here."
          }
          action={canManage ? <CreateRoadmapButton squadOptions={squadOptions} /> : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {roadmaps.map((r) => (
            <WorkCard
              key={r.id}
              href={`/roadmaps/${r.id}`}
              title={r.name}
              progress={r.progress}
              badges={
                <>
                  <Badge tone="neutral">
                    {r.quarter} {r.year}
                  </Badge>
                  <EnumBadge
                    value={r.status as RoadmapStatusName}
                    labels={ROADMAP_STATUS_LABELS}
                    tones={ROADMAP_STATUS_TONE}
                  />
                </>
              }
              subtitle={
                <>
                  {r.squad?.name}
                  {r.squad && r.squad.tribes.length > 0
                    ? ` · ${r.squad.tribes.join(", ")}`
                    : ""}
                </>
              }
              actions={
                canManage && (
                  <RoadmapActionsMenu
                    id={r.id}
                    name={r.name}
                    values={toRoadmapFormValues(r)}
                    squadOptions={squadOptions}
                  />
                )
              }
              meta={[
                {
                  icon: FolderKanban,
                  text: `${r._count.projects} ${r._count.projects === 1 ? "project" : "projects"}`,
                },
                {
                  icon: CalendarRange,
                  text: `${formatDate(r.startDate)} – ${formatDate(r.endDate)}`,
                  title: "Roadmap period",
                },
                {
                  icon: Wallet,
                  text:
                    r.budgetPlanned != null || r.budgetActual != null
                      ? `${formatCurrency(r.budgetActual != null ? Number(r.budgetActual) : null)} / ${formatCurrency(r.budgetPlanned != null ? Number(r.budgetPlanned) : null)}`
                      : null,
                  title: "Actual / planned",
                },
                {
                  icon: User,
                  text: r.owner ? (r.owner.name ?? r.owner.email) : null,
                  title: "Owner",
                },
              ]}
            />
          ))}
        </div>
      )}
    </div>
  );
}
