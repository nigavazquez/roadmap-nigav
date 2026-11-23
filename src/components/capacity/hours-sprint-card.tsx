import { formatHours } from "@/lib/utils";
import { formatDate } from "@/lib/dates";
import type { SprintLoad } from "@/modules/capacity/queries";
import { Semaphore } from "@/components/shared/semaphore";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { CapacityForm } from "@/components/capacity/capacity-form";

/*
  La tarjeta de un sprint en el modelo por horas: demanda estimada contra horas
  disponibles. Es la pantalla de siempre, y un squad en modo HOURS la tiene que
  seguir viendo igual (ver la spec `capacity-planning`).
*/

/**
 * Barra de carga: puede pasar del 100 %, y ahí es cuando importa. El color sale
 * del semáforo ya calculado, así barra y semáforo no pueden contradecirse.
 */
function LoadBar({
  ratio,
  semaphore,
}: {
  ratio: number | null;
  semaphore: "GREEN" | "YELLOW" | "RED" | null;
}) {
  if (ratio == null || semaphore == null) {
    return <span className="text-xs text-muted-foreground">No capacity entered</span>;
  }
  const pct = Math.round(ratio * 100);
  return (
    <div className="flex items-center gap-2">
      <Progress
        value={Math.min(100, pct)}
        barClassName={
          semaphore === "RED"
            ? "bg-[var(--sem-red)]"
            : semaphore === "YELLOW"
              ? "bg-[var(--sem-yellow)]"
              : "bg-[var(--sem-green)]"
        }
        className="w-24"
      />
      <span className="text-xs tabular-nums text-muted-foreground">{pct}%</span>
    </div>
  );
}

export function HoursSprintCard({
  sprint,
  canManage,
  people,
}: {
  sprint: SprintLoad;
  canManage: boolean;
  people: { value: string; label: string }[];
}) {
  const balance = sprint.totalAvailable - sprint.totalDemand;
  const hasCapacity = sprint.totalAvailable > 0;
  const coverage =
    sprint.taskCount > 0 && sprint.estimatedCount < sprint.taskCount;

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2">
            {sprint.name}
            {sprint.isCurrent && <Badge tone="progress">In progress</Badge>}
          </CardTitle>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {formatDate(sprint.startDate)} — {formatDate(sprint.endDate)} ·{" "}
            {sprint.taskCount} tasks
          </p>
        </div>
        <div className="text-right">
          <p className="text-sm text-muted-foreground">Demand / Capacity</p>
          <p className="text-lg font-semibold tabular-nums">
            {formatHours(sprint.totalDemand)}
            <span className="text-muted-foreground"> / </span>
            {hasCapacity ? formatHours(sprint.totalAvailable) : "—"}
          </p>
          {hasCapacity && (
            <p
              className={`text-sm tabular-nums ${
                balance < 0 ? "text-[var(--sem-red)]" : "text-muted-foreground"
              }`}
            >
              {balance < 0 ? "Over by " : "Free: "}
              {formatHours(Math.abs(balance))}
            </p>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {coverage && (
          // Sin esto, un total bajo se leería como "hay lugar" cuando en
          // realidad es que nadie estimó.
          <p className="rounded-md tone-warning px-3 py-2 text-sm">
            Based on {sprint.estimatedCount} of {sprint.taskCount} tasks: the
            remaining {sprint.taskCount - sprint.estimatedCount} have no
            hours entered, so the real demand is higher.
          </p>
        )}

        {sprint.people.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No work assigned and no capacity entered for this sprint.
          </p>
        ) : (
          <Table>
            <THead>
              <TR>
                <TH>Person</TH>
                <TH>Assigned</TH>
                <TH>Available</TH>
                <TH>Load</TH>
                <TH>Status</TH>
              </TR>
            </THead>
            <TBody>
              {sprint.people.map((p) => (
                <TR key={p.userId}>
                  <TD>
                    <span className="font-medium">{p.name ?? p.email}</span>
                    {p.estimatedCount < p.taskCount && (
                      <span className="ml-2 text-xs text-muted-foreground">
                        {p.estimatedCount}/{p.taskCount} estimated
                      </span>
                    )}
                  </TD>
                  <TD className="tabular-nums">{formatHours(p.demandHours)}</TD>
                  <TD className="tabular-nums">
                    {p.availableHours == null ? "—" : formatHours(p.availableHours)}
                  </TD>
                  <TD>
                    <LoadBar ratio={p.ratio} semaphore={p.semaphore} />
                  </TD>
                  <TD>
                    {p.semaphore ? <Semaphore value={p.semaphore} showLabel /> : "—"}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}

        {sprint.unassignedHours > 0 && (
          <p className="text-sm text-muted-foreground">
            {formatHours(sprint.unassignedHours)} of work with no active owner: it
            cannot be charged to anyone.
          </p>
        )}

        {canManage && <CapacityForm sprintId={sprint.id} people={people} />}
      </CardContent>
    </Card>
  );
}

