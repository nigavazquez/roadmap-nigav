"use client";

import { useActionState, useEffect, useState } from "react";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { Field } from "@/components/shared/field";
import {
  periodLabel,
  periodRange,
  validAnchors,
  type PeriodType,
} from "@/lib/business";
import { formatDate } from "@/lib/dates";
import { ROADMAP_STATUS_LABELS, toOptions } from "@/config/enums";
import { initialActionState } from "@/lib/action-state";
import {
  createRoadmapAction,
  updateRoadmapAction,
} from "@/modules/roadmaps/actions";
import type { RoadmapFormValues } from "@/modules/roadmaps/form-values";
import { useActionToast } from "@/components/ui/toast";


/**
 * Granularidades del período. El trimestre que se elige es el de **arranque**:
 * un semestre empieza en Q1 o Q3, un año en Q1.
 */
const PERIOD_OPTIONS = [
  { value: "QUARTER", label: "Quarterly" },
  { value: "HALF", label: "Half-year" },
  { value: "YEAR", label: "Annual" },
] as const;

const ANCHOR_LABELS: Record<string, string> = {
  QUARTER_Q1: "Q1 · Jan–Mar",
  QUARTER_Q2: "Q2 · Apr–Jun",
  QUARTER_Q3: "Q3 · Jul–Sep",
  QUARTER_Q4: "Q4 · Oct–Dec",
  HALF_Q1: "H1 · Jan–Jun",
  HALF_Q3: "H2 · Jul–Dec",
  YEAR_Q1: "Full year · Jan–Dec",
};
const STATUS_OPTIONS = toOptions(ROADMAP_STATUS_LABELS);

export function RoadmapFormDialog({
  mode,
  roadmapId,
  defaultValues,
  squadOptions,
  open,
  onOpenChange,
}: {
  mode: "create" | "edit";
  roadmapId?: string;
  defaultValues: RoadmapFormValues;
  squadOptions: { id: string; name: string }[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const action =
    mode === "create"
      ? createRoadmapAction
      : updateRoadmapAction.bind(null, roadmapId ?? "");

  const [year, setYear] = useState(defaultValues.year);
  const [periodType, setPeriodType] = useState<PeriodType>(
    (defaultValues.periodType as PeriodType) || "QUARTER"
  );
  const [quarter, setQuarter] = useState(defaultValues.quarter);
  // El rango sale de las tres elecciones; es lo mismo que va a calcular el
  // servidor, así que lo que se ve es lo que se guarda.
  const rango = periodRange(Number(year) || new Date().getFullYear(), quarter, periodType);

  const [state, formAction, pending] = useActionState(
    action,
    initialActionState
  );
  useActionToast(state);

  useEffect(() => {
    if (state.ok) onOpenChange(false);
  }, [state.ok, onOpenChange]);

  const errors = state.errors ?? {};

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {mode === "create" ? "New roadmap" : "Edit roadmap"}
          </DialogTitle>
        </DialogHeader>

        <form action={formAction} className="flex min-h-0 flex-col">
          <DialogBody className="space-y-4">
            {state.message && !state.ok && (
              <p className="rounded-md border tone-danger px-3 py-2 text-sm">
                {state.message}
              </p>
            )}

            <Field label="Name" htmlFor="name" required error={errors.name}>
              <Input
                id="name"
                name="name"
                defaultValue={defaultValues.name}
                placeholder="e.g. Q3 2026 – IT Infrastructure"
                autoFocus
              />
            </Field>

            <div className="grid grid-cols-3 gap-4">
              <Field label="Year" htmlFor="year" required error={errors.year}>
                <Input
                  id="year"
                  name="year"
                  type="number"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                />
              </Field>
              <Field
                label="Duration"
                htmlFor="periodType"
                required
                error={errors.periodType}
              >
                <Select
                  id="periodType"
                  name="periodType"
                  value={periodType}
                  onChange={(e) => {
                    const next = e.target.value as PeriodType;
                    setPeriodType(next);
                    // Si el trimestre elegido no sirve de arranque para la
                    // duración nueva, se cae al primero que sí.
                    const validos = validAnchors(next);
                    if (!validos.includes(quarter)) setQuarter(validos[0]);
                  }}
                >
                  {PERIOD_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Period" htmlFor="quarter" required error={errors.quarter}>
                <Select
                  id="quarter"
                  name="quarter"
                  value={quarter}
                  onChange={(e) => setQuarter(e.target.value)}
                  disabled={periodType === "YEAR"}
                >
                  {validAnchors(periodType).map((q) => (
                    <option key={q} value={q}>
                      {ANCHOR_LABELS[`${periodType}_${q}`] ?? q}
                    </option>
                  ))}
                </Select>
                {/*
                  Un control deshabilitado no viaja en el submit, así que el año
                  —que es el único período sin nada para elegir— llegaba sin
                  trimestre de arranque y el alta se caía con "Invalid input".
                  El select queda gris porque no hay decisión que tomar; el
                  valor lo lleva este campo.
                */}
                {periodType === "YEAR" ? (
                  <input type="hidden" name="quarter" value={quarter} />
                ) : null}
              </Field>
            </div>

            {/*
              Las fechas se muestran, no se cargan: las deriva el servidor del
              período. Que un roadmap declarado Q3 arrancara en junio fue un bug
              real, y la única forma de que no vuelva es que nadie las tipee.
            */}
            <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
              <span className="text-muted-foreground">Period: </span>
              <span className="font-medium">
                {periodLabel(Number(year) || 0, quarter, periodType)}
              </span>
              <span className="text-muted-foreground"> · </span>
              <span className="tabular-nums">
                {formatDate(rango.startDate)} — {formatDate(rango.endDate)}
              </span>
              <span className="ml-2 text-xs text-muted-foreground">
                (computed automatically)
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Field label="Squad" htmlFor="squadId" required error={errors.squadId}>
                <Select
                  id="squadId"
                  name="squadId"
                  defaultValue={defaultValues.squadId}
                >
                  <option value="" disabled>
                    Pick a squad…
                  </option>
                  {squadOptions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Status" htmlFor="status" required error={errors.status}>
                <Select
                  id="status"
                  name="status"
                  defaultValue={defaultValues.status}
                >
                  {STATUS_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            <Field label="Overall objective" htmlFor="objective" error={errors.objective}>
              <Textarea
                id="objective"
                name="objective"
                defaultValue={defaultValues.objective}
                placeholder="What is this roadmap trying to achieve?"
              />
            </Field>

            <div className="grid grid-cols-2 gap-4">
              <Field
                label="Budget planned"
                htmlFor="budgetPlanned"
                error={errors.budgetPlanned}
              >
                <Input
                  id="budgetPlanned"
                  name="budgetPlanned"
                  type="number"
                  step="0.01"
                  min="0"
                  defaultValue={defaultValues.budgetPlanned}
                  placeholder="0"
                />
              </Field>
              <Field
                label="Budget spent"
                htmlFor="budgetActual"
                error={errors.budgetActual}
              >
                <Input
                  id="budgetActual"
                  name="budgetActual"
                  type="number"
                  step="0.01"
                  min="0"
                  defaultValue={defaultValues.budgetActual}
                  placeholder="0"
                />
              </Field>
            </div>

            <Field label="Notes" htmlFor="notes" error={errors.notes}>
              <Textarea
                id="notes"
                name="notes"
                defaultValue={defaultValues.notes}
              />
            </Field>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={pending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending
                ? "Saving…"
                : mode === "create"
                  ? "Create roadmap"
                  : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
