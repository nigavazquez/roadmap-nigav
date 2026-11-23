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
import { EnumBadge } from "@/components/shared/enum-badge";
import {
  RISK_FACTOR_LABELS,
  RISK_LEVEL_LABELS,
  RISK_LEVEL_TONE,
  RISK_STATUS_LABELS,
  toOptions,
  type RiskFactorName,
} from "@/config/enums";
import { computeRiskLevel } from "@/lib/business";
import { initialActionState } from "@/lib/action-state";
import { createRiskAction, updateRiskAction } from "@/modules/risks/actions";
import type { RiskFormValues } from "@/modules/risks/form-values";
import type { Option } from "@/modules/projects/form-values";
import { useActionToast } from "@/components/ui/toast";

const FACTOR_OPTIONS = toOptions(RISK_FACTOR_LABELS);
const STATUS_OPTIONS = toOptions(RISK_STATUS_LABELS);

export function RiskFormDialog({
  mode,
  riskId,
  projectIdForUpdate,
  defaultValues,
  projects,
  users,
  open,
  onOpenChange,
}: {
  mode: "create" | "edit";
  riskId?: string;
  projectIdForUpdate?: string;
  defaultValues: RiskFormValues;
  projects: Option[];
  users: Option[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const action =
    mode === "create"
      ? createRiskAction
      : updateRiskAction.bind(null, riskId ?? "", projectIdForUpdate ?? "");

  const [state, formAction, pending] = useActionState(action, initialActionState);
  useActionToast(state);
  const [probability, setProbability] = useState(defaultValues.probability);
  const [impact, setImpact] = useState(defaultValues.impact);

  useEffect(() => {
    if (state.ok) onOpenChange(false);
  }, [state.ok, onOpenChange]);

  const level = computeRiskLevel(
    probability as RiskFactorName,
    impact as RiskFactorName
  );
  const errors = state.errors ?? {};

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {mode === "create" ? "New risk" : "Edit risk"}
          </DialogTitle>
        </DialogHeader>

        <form action={formAction} className="flex min-h-0 flex-col">
          <DialogBody className="space-y-4">
            {state.message && !state.ok && (
              <p className="rounded-md border tone-danger px-3 py-2 text-sm">
                {state.message}
              </p>
            )}

            <Field label="Project" htmlFor="projectId" required error={errors.projectId}>
              <Select
                id="projectId"
                name="projectId"
                defaultValue={defaultValues.projectId}
                disabled={mode === "edit"}
              >
                <option value="">Select…</option>
                {projects.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Title" htmlFor="title" required error={errors.title}>
              <Input id="title" name="title" defaultValue={defaultValues.title} autoFocus />
            </Field>

            <Field label="Description" htmlFor="description" error={errors.description}>
              <Textarea id="description" name="description" defaultValue={defaultValues.description} />
            </Field>

            <div className="grid grid-cols-2 gap-4">
              <Field label="Likelihood" htmlFor="probability" required error={errors.probability}>
                <Select id="probability" name="probability" value={probability} onChange={(e) => setProbability(e.target.value)}>
                  {FACTOR_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Impact" htmlFor="impact" required error={errors.impact}>
                <Select id="impact" name="impact" value={impact} onChange={(e) => setImpact(e.target.value)}>
                  {FACTOR_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              </Field>
            </div>

            <div className="flex items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
              <span className="text-muted-foreground">Calculated risk level:</span>
              <EnumBadge value={level} labels={RISK_LEVEL_LABELS} tones={RISK_LEVEL_TONE} />
            </div>

            <Field label="Mitigation plan" htmlFor="mitigation" error={errors.mitigation}>
              <Textarea id="mitigation" name="mitigation" defaultValue={defaultValues.mitigation} />
            </Field>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field label="Owner" htmlFor="ownerId" error={errors.ownerId}>
                <Select id="ownerId" name="ownerId" defaultValue={defaultValues.ownerId}>
                  <option value="">Unassigned</option>
                  {users.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Target date" htmlFor="targetDate" error={errors.targetDate}>
                <Input id="targetDate" name="targetDate" type="date" defaultValue={defaultValues.targetDate} />
              </Field>
              <Field label="Status" htmlFor="status" required error={errors.status}>
                <Select id="status" name="status" defaultValue={defaultValues.status}>
                  {STATUS_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              </Field>
            </div>
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : mode === "create" ? "Registrar" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
