"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Field } from "@/components/shared/field";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { initialActionState } from "@/lib/action-state";
import {
  deleteSprintAction,
  generateSprintsAction,
} from "@/modules/sprints/actions";
import { formatDate } from "@/lib/dates";
import { useActionToast } from "@/components/ui/toast";

export interface SprintRow {
  id: string;
  name: string;
  year: number;
  number: number;
  startDate: Date;
  endDate: Date;
  externalSource: string | null;
  _count: { tasks: number; capacities: number };
}

function Delete({ id, name, blocked }: { id: string; name: string; blocked: boolean }) {
  const router = useRouter();
  const [state, remove, pending] = useActionState(
    deleteSprintAction.bind(null, id),
    initialActionState
  );
  useActionToast(state);
  useEffect(() => {
    if (state.ok) router.refresh();
  }, [state.ok, router]);

  if (blocked) return null;
  return (
    <form action={remove}>
      <Button
        type="submit"
        variant="ghost"
        size="sm"
        disabled={pending}
        aria-label={`Delete ${name}`}
        className="text-[var(--tone-danger-fg)]"
      >
        <Trash2 />
      </Button>
    </form>
  );
}

export function SprintsSettings({
  sprints,
  years,
  canManage,
  now,
  currentYear,
}: {
  sprints: SprintRow[];
  years: number[];
  canManage: boolean;
  /**
   * El reloj lo pone el servidor. Leerlo en el render haría que el marcado del
   * sprint en curso pudiera diferir entre lo que se sirve y lo que se hidrata.
   */
  now: number;
  currentYear: number;
}) {
  const router = useRouter();
  const [state, generate, pending] = useActionState(
    generateSprintsAction,
    initialActionState
  );
  useActionToast(state);
  useEffect(() => {
    if (state.ok) router.refresh();
  }, [state.ok, router]);

  const opcionesAnio = [currentYear, currentYear + 1];

  return (
    <div>
      {canManage && (
        <form action={generate} className="mb-4 flex flex-wrap items-end gap-3">
          <Field label="Year" htmlFor="year" className="min-w-32">
            <Select id="year" name="year" defaultValue={String(currentYear)}>
              {opcionesAnio.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </Select>
          </Field>
          <Button type="submit" disabled={pending}>
            <CalendarPlus /> {pending ? "Generating…" : "Generate the year"}
          </Button>
        </form>
      )}

      {state.message && (
        <p
          role="status"
          className={`mb-3 rounded-md border px-3 py-2 text-sm ${
            state.ok ? "tone-success" : "tone-danger"
          }`}
        >
          {state.message}
        </p>
      )}

      {sprints.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-6 text-center">
          <p className="text-sm font-medium">No sprints loaded</p>
          <p className="mx-auto mt-1 max-w-prose text-sm text-muted-foreground">
            Without sprints every task stays in the backlog and capacity has no period to measure against. They are generated a year at a time, on the team&apos;s fortnightly cadence.
          </p>
        </div>
      ) : (
        <>
          {years.length > 1 && (
            <p className="mb-2 text-xs text-muted-foreground">
              Years loaded: {years.join(" · ")}
            </p>
          )}
          <Table>
            <THead>
              <TR>
                <TH>Sprint</TH>
                <TH>From</TH>
                <TH>To</TH>
                <TH>Load</TH>
                <TH className="w-px" />
              </TR>
            </THead>
            <TBody>
              {sprints.map((s) => {
                const enCurso =
                  new Date(s.startDate).getTime() <= now &&
                  now <= new Date(s.endDate).getTime();
                const conCarga = s._count.tasks > 0 || s._count.capacities > 0;
                return (
                  <TR key={s.id}>
                    <TD className="whitespace-nowrap text-sm">
                      {s.name}
                      {enCurso && (
                        <Badge tone="progress" className="ml-2">
                          current
                        </Badge>
                      )}
                      {s.externalSource && (
                        <Badge tone="neutral" className="ml-2">
                          importado
                        </Badge>
                      )}
                    </TD>
                    <TD className="whitespace-nowrap text-sm">
                      {formatDate(s.startDate)}
                    </TD>
                    <TD className="whitespace-nowrap text-sm">
                      {formatDate(s.endDate)}
                    </TD>
                    <TD className="text-sm tabular-nums text-muted-foreground">
                      {s._count.tasks > 0 ? `${s._count.tasks} tasks` : "—"}
                    </TD>
                    <TD>
                      {canManage && (
                        <Delete id={s.id} name={s.name} blocked={conCarga} />
                      )}
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        </>
      )}
    </div>
  );
}
