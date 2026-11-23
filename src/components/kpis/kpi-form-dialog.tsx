"use client";

import { useActionState, useEffect } from "react";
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
import { Select } from "@/components/ui/select";
import { Field } from "@/components/shared/field";
import { SEMAPHORE_LABELS, toOptions } from "@/config/enums";
import { initialActionState } from "@/lib/action-state";
import { createKpiAction, updateKpiAction } from "@/modules/kpis/actions";
import type { KpiFormValues } from "@/modules/kpis/form-values";
import type { Option } from "@/modules/projects/form-values";
import { useActionToast } from "@/components/ui/toast";

const SEMAPHORE_OPTIONS = toOptions(SEMAPHORE_LABELS);

export function KpiFormDialog({
  mode,
  kpiId,
  projectIdForUpdate,
  defaultValues,
  projects,
  users,
  open,
  onOpenChange,
}: {
  mode: "create" | "edit";
  kpiId?: string;
  projectIdForUpdate?: string;
  defaultValues: KpiFormValues;
  projects: Option[];
  users: Option[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const action =
    mode === "create"
      ? createKpiAction
      : updateKpiAction.bind(null, kpiId ?? "", projectIdForUpdate ?? "");

  const [state, formAction, pending] = useActionState(action, initialActionState);
  useActionToast(state);

  useEffect(() => {
    if (state.ok) onOpenChange(false);
  }, [state.ok, onOpenChange]);

  const errors = state.errors ?? {};

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "New indicator" : "Edit indicator"}</DialogTitle>
        </DialogHeader>

        <form action={formAction} className="flex min-h-0 flex-col">
          <DialogBody className="space-y-4">
            {state.message && !state.ok && (
              <p className="rounded-md border tone-danger px-3 py-2 text-sm">{state.message}</p>
            )}

            <Field label="Project" htmlFor="projectId" required error={errors.projectId}>
              <Select id="projectId" name="projectId" defaultValue={defaultValues.projectId} disabled={mode === "edit"}>
                <option value="">Select…</option>
                {projects.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </Select>
              {/*
                Un control deshabilitado no viaja en el submit: al editar, el
                proyecto llegaba vacío y la edición se caía pidiendo el proyecto
                que ya estaba elegido. El select queda gris porque un indicador
                no se muda de proyecto; el valor lo lleva este campo.
              */}
              {mode === "edit" ? (
                <input type="hidden" name="projectId" value={defaultValues.projectId} />
              ) : null}
            </Field>

            <Field label="Indicator name" htmlFor="name" required error={errors.name}>
              <Input id="name" name="name" defaultValue={defaultValues.name} autoFocus />
            </Field>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Field label="Current value" htmlFor="currentValue" error={errors.currentValue}>
                <Input id="currentValue" name="currentValue" type="number" step="any" defaultValue={defaultValues.currentValue} />
              </Field>
              <Field label="Objective" htmlFor="targetValue" error={errors.targetValue}>
                <Input id="targetValue" name="targetValue" type="number" step="any" defaultValue={defaultValues.targetValue} />
              </Field>
              <Field label="Unit" htmlFor="unit" error={errors.unit}>
                <Input id="unit" name="unit" defaultValue={defaultValues.unit} placeholder="%, days…" />
              </Field>
              <Field label="Frequency" htmlFor="frequency" error={errors.frequency}>
                <Input id="frequency" name="frequency" defaultValue={defaultValues.frequency} placeholder="Monthly…" />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Field label="Owner" htmlFor="ownerId" error={errors.ownerId}>
                <Select id="ownerId" name="ownerId" defaultValue={defaultValues.ownerId}>
                  <option value="">Unassigned</option>
                  {users.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Status light" htmlFor="semaphore" required error={errors.semaphore}>
                <Select id="semaphore" name="semaphore" defaultValue={defaultValues.semaphore}>
                  {SEMAPHORE_OPTIONS.map((o) => (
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
              {pending ? "Saving…" : mode === "create" ? "Create" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
