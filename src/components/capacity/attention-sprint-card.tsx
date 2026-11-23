import { formatHours } from "@/lib/utils";
import { formatDate } from "@/lib/dates";
import type { KtloFigure, SprintAttention } from "@/modules/capacity/attention";
import { Semaphore } from "@/components/shared/semaphore";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { CapacityForm } from "@/components/capacity/capacity-form";

/*
  La tarjeta de un sprint en el modelo por atención humana: frentes en curso,
  composición por tamaño, KTLO contra el foco y flujo de cerradas. Ver
  docs/capacidad.md.
*/

const SIZES = ["S", "M", "L"] as const;

/** El semáforo de atención habla de un tope, no de una meta como los KPIs. */
const STATUS_LABELS = { GREEN: "OK", YELLOW: "At limit", RED: "Over limit" } as const;

function pct(ratio: number | null) {
  return ratio == null ? null : `${Math.round(ratio * 100)}%`;
}

/** KTLO en horas, con su porcentaje si hay foco y de dónde sale el número. */
function Ktlo({ value }: { value: KtloFigure | null }) {
  if (!value) return <span className="text-muted-foreground">—</span>;
  const share = pct(value.ratio);
  return (
    <span className="tabular-nums">
      {formatHours(value.hours)}
      {share && <span className="text-muted-foreground"> · {share}</span>}
      {value.source !== "actual" && (
        <span className="ml-1 text-xs text-muted-foreground">
          ({value.source === "planned" ? "planned" : "planned + actual"})
        </span>
      )}
    </span>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-lg font-semibold tabular-nums">{children}</p>
    </div>
  );
}

export function AttentionSprintCard({
  sprint,
  canManage,
  people,
}: {
  sprint: SprintAttention;
  canManage: boolean;
  people: { value: string; label: string }[];
}) {
  const sized = sprint.sizes.S + sprint.sizes.M + sprint.sizes.L;
  const medians = SIZES.filter((s) => sprint.closed.medianDays[s] != null);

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
            {sized + sprint.unsized} tasks
            {sprint.ktloTasks > 0 && ` · ${sprint.ktloTasks} KTLO`}
          </p>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Stat label="Squad WIP">
            {sprint.wip == null ? "—" : sprint.wip}
            {sprint.wip != null && (
              <span className="text-sm font-normal text-muted-foreground">
                {" "}
                · limit {sprint.wipLimit}/person
              </span>
            )}
          </Stat>
          <Stat label="Tasks by size">
            {SIZES.map((s) => `${s} ${sprint.sizes[s]}`).join(" · ")}
          </Stat>
          <Stat label="KTLO">
            <Ktlo value={sprint.ktlo} />
          </Stat>
          <Stat label="Closed this sprint">
            {sprint.closed.count}
            {medians.length > 0 && (
              <span className="block text-xs font-normal text-muted-foreground">
                median days:{" "}
                {medians
                  .map((s) => `${s} ${sprint.closed.medianDays[s]?.toFixed(1)}`)
                  .join(" · ")}
              </span>
            )}
          </Stat>
        </div>

        {(sprint.unsized > 0 || sprint.largeUndivided > 0) && (
          // Sin tamaño la composición no dice nada, y una L entera es la señal
          // de que hay que dividir: las dos cosas van a la vista.
          <p className="rounded-md tone-warning px-3 py-2 text-sm">
            {sprint.unsized > 0 &&
              `${sprint.unsized} task${sprint.unsized === 1 ? " has" : "s have"} no size`}
            {sprint.unsized > 0 && sprint.largeUndivided > 0 && " · "}
            {sprint.largeUndivided > 0 &&
              `${sprint.largeUndivided} L task${
                sprint.largeUndivided === 1 ? "" : "s"
              } not split`}
            .
          </p>
        )}

        {sprint.inactiveOwnerFronts != null && sprint.inactiveOwnerFronts > 0 && (
          <p className="rounded-md tone-warning px-3 py-2 text-sm">
            {sprint.inactiveOwnerFronts} task
            {sprint.inactiveOwnerFronts === 1 ? " is" : "s are"} in progress under people
            who are no longer active. They are not anyone&apos;s WIP: reassign them.
          </p>
        )}

        {sprint.closed.withoutStart > 0 && (
          <p className="text-xs text-muted-foreground">
            {sprint.closed.withoutStart} closed without an actual start date: they
            count as closed but are left out of the median.
          </p>
        )}

        {sprint.people.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No work assigned and no focus entered for this sprint.
          </p>
        ) : (
          <Table>
            <THead>
              <TR>
                <TH>Person</TH>
                <TH>WIP</TH>
                <TH>Tasks S/M/L</TH>
                <TH>KTLO (h)</TH>
                <TH>Focus available (h)</TH>
                <TH>Status</TH>
              </TR>
            </THead>
            <TBody>
              {sprint.people.map((p) => (
                <TR key={p.userId}>
                  <TD>
                    <span className="font-medium">{p.name ?? p.email}</span>
                    {p.unsized > 0 && (
                      <span className="ml-2 text-xs text-muted-foreground">
                        {p.unsized} with no size
                      </span>
                    )}
                  </TD>
                  <TD className="tabular-nums">
                    {p.wip == null ? (
                      "—"
                    ) : (
                      <span className="inline-flex items-center gap-2">
                        {p.wip}
                        {p.wipSemaphore && <Semaphore value={p.wipSemaphore} />}
                      </span>
                    )}
                  </TD>
                  <TD className="tabular-nums">
                    {SIZES.map((s) => p.sizes[s]).join(" / ")}
                  </TD>
                  <TD>
                    <Ktlo value={p.ktlo} />
                  </TD>
                  <TD className="tabular-nums">
                    {p.focusHours == null ? "—" : formatHours(p.focusHours)}
                  </TD>
                  <TD>
                    {p.status ? (
                      <Semaphore value={p.status} showLabel labels={STATUS_LABELS} />
                    ) : (
                      "—"
                    )}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}

        {canManage && <CapacityForm sprintId={sprint.id} people={people} mode="ATTENTION" />}
      </CardContent>
    </Card>
  );
}
