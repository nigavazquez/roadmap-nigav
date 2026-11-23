"use client";

import { useActionState } from "react";
import { initialActionState } from "@/lib/action-state";
import { updateFactorAction } from "@/modules/estimation/actions";
import { WORK_KIND_LABELS, WORK_KIND_TONE, type WorkKindName } from "@/config/enums";
import { EnumBadge } from "@/components/shared/enum-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TD, TR } from "@/components/ui/table";
import { useActionToast } from "@/components/ui/toast";

export interface FactorRowData {
  id: string;
  workKind: WorkKindName;
  factor: number;
  notes: string | null;
}

/**
 * Una fila = un formulario. Es el patrón que ya usa `project-members.tsx`:
 * evita el estado compartido de un "guardar todo" y deja que cada factor se
 * corrija sin tocar los demás.
 */
export function EstimationFactorRow({
  row,
  canManage,
}: {
  row: FactorRowData;
  canManage: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    updateFactorAction,
    initialActionState
  );
  useActionToast(state);
  const error = state.errors?.factor?.[0];
  /** 0,65 → "35 % menos tiempo". Es la lectura que le importa a quien planifica. */
  const savingPct = Math.round((1 - row.factor) * 100);

  return (
    <TR>
      <TD>
        <EnumBadge
          value={row.workKind}
          labels={WORK_KIND_LABELS}
          tones={WORK_KIND_TONE}
        />
      </TD>
      <TD className="max-w-sm text-muted-foreground">{row.notes ?? "—"}</TD>
      <TD>
        <form action={formAction} className="flex items-center gap-2">
          <input type="hidden" name="id" value={row.id} />
          <input type="hidden" name="notes" value={row.notes ?? ""} />
          <Input
            name="factor"
            type="number"
            step="0.05"
            min="0.1"
            max="2"
            defaultValue={row.factor}
            disabled={!canManage}
            aria-label={`Factor for ${WORK_KIND_LABELS[row.workKind]}`}
            className="w-24"
          />
          {canManage && (
            <Button type="submit" variant="outline" size="sm" disabled={pending}>
              {pending ? "…" : "Save"}
            </Button>
          )}
        </form>
        {error && <p className="mt-1 text-xs text-[var(--sem-red)]">{error}</p>}
        {state.message && !state.ok && !error && (
          <p className="mt-1 text-xs text-[var(--sem-red)]">{state.message}</p>
        )}
      </TD>
      <TD className="tabular-nums text-muted-foreground">
        {savingPct === 0
          ? "no adjustment"
          : savingPct > 0
            ? `${savingPct} % menos`
            : `${-savingPct} % more`}
      </TD>
    </TR>
  );
}
