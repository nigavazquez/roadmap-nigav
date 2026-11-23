import type { Metadata } from "next";
import { Gauge, Inbox, Info } from "lucide-react";
import { requireUser } from "@/lib/rbac/session";
import { can } from "@/lib/rbac/permissions";
import { getActiveSquad } from "@/lib/squad-context";
import {
  getBacklogSummary,
  getCapacityModel,
  listSprintLoads,
  listSquadMembers,
} from "@/modules/capacity/queries";
import { listSprintAttention } from "@/modules/capacity/attention";
import { formatHours } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { SquadChip } from "@/components/shared/squad-chip";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { HoursSprintCard } from "@/components/capacity/hours-sprint-card";
import { AttentionSprintCard } from "@/components/capacity/attention-sprint-card";
import { AttentionGuide } from "@/components/capacity/attention-guide";

export const metadata: Metadata = { title: "Capacity" };

export default async function CapacityPage() {
  const user = await requireUser();
  const active = await getActiveSquad();
  const { model, wipLimit } = await getCapacityModel(active.squad?.id ?? null);
  const attention = model === "ATTENTION" && active.squad !== null;

  const [sprints, backlog, members, attentionSprints] = await Promise.all([
    listSprintLoads(active.scopeIds ?? null),
    getBacklogSummary(active.scopeIds ?? null),
    listSquadMembers(active.scopeIds ?? null),
    attention && active.squad ? listSprintAttention(active.squad.id, wipLimit) : null,
  ]);

  const canManage = can("capacity:manage", { globalRole: user.role });
  const people = members.map((m) => ({ value: m.id, label: m.name ?? m.email }));

  /*
    Sin miembros no hay entre quiénes repartir, y una pantalla vacía se lee como
    "nadie tiene horas cargadas" en vez de "falta decir quién es de este squad".
    Sólo aplica con un squad puntual elegido: sin elección el vacío significa
    que no hay usuarios activos, que es otro problema.
  */
  const squadSinMiembros = active.squad !== null && members.length === 0;

  // Los sprints ya terminados no aportan a la planificación.
  const now = new Date();
  const relevant = sprints.filter((s) => s.endDate >= now || s.isCurrent);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Capacity"
        description={
          attention
            ? "Human attention sprint by sprint: work in progress, size, KTLO and flow."
            : "Committed hours against available hours, sprint by sprint."
        }
        titleBadge={<SquadChip squad={active.squad} tribe={active.tribe} />}
      />

      {attention && <AttentionGuide />}

      {squadSinMiembros && (
        <div className="flex items-start gap-2 rounded-md border border-[var(--tone-warning-bd)] bg-[var(--tone-warning-bg)] px-3 py-2 text-sm text-[var(--tone-warning-fg)]">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>
            Nobody is assigned to the squad <strong>{active.squad?.name}</strong>,
            so there is nobody to split hours between. It is not that they have no
            capacity entered: it is that nobody has said who is in it, in{" "}
            <a className="underline" href="/admin/users">
              user administration
            </a>
            .
          </p>
        </div>
      )}

      {relevant.length === 0 ? (
        <EmptyState
          icon={Gauge}
          title="No sprints ahead"
          description="Sprints are generated for the whole year in Settings."
        />
      ) : attentionSprints ? (
        <div className="space-y-4">
          {attentionSprints.map((s) => (
            <AttentionSprintCard key={s.id} sprint={s} canManage={canManage} people={people} />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {relevant.map((s) => (
            <HoursSprintCard key={s.id} sprint={s} canManage={canManage} people={people} />
          ))}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Inbox className="size-4" aria-hidden />
            Unplanned backlog
          </CardTitle>
        </CardHeader>
        <CardContent>
          {backlog.taskCount === 0 ? (
            <p className="text-sm text-muted-foreground">
              All open work is assigned to a sprint.
            </p>
          ) : (
            <p className="text-sm">
              <span className="font-semibold tabular-nums">
                {backlog.taskCount} tasks
              </span>{" "}
              ·{" "}
              <span className="font-semibold tabular-nums">
                {formatHours(backlog.estimatedHours)}
              </span>{" "}
              waiting for a sprint.{" "}
              <span className="text-muted-foreground">
                It is outside the capacity calculation because it is not committed
                to any period
                {backlog.estimatedCount < backlog.taskCount &&
                  `, and ${backlog.taskCount - backlog.estimatedCount} of those tasks have no hours entered`}
                .
              </span>
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
