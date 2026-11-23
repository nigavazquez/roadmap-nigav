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
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { Field } from "@/components/shared/field";
import { MILESTONE_STATUS_LABELS, toOptions } from "@/config/enums";
import { initialActionState } from "@/lib/action-state";
import {
  createMilestoneAction,
  updateMilestoneAction,
} from "@/modules/milestones/actions";
import type { MilestoneFormValues } from "@/modules/milestones/form-values";
import type { Option } from "@/modules/projects/form-values";
import { useActionToast } from "@/components/ui/toast";

const STATUS_OPTIONS = toOptions(MILESTONE_STATUS_LABELS);

export function MilestoneFormDialog({
  mode,
  milestoneId,
  projectIdForUpdate,
  defaultValues,
  projects,
  users,
  open,
  onOpenChange,
}: {
  mode: "create" | "edit";
  milestoneId?: string;
  projectIdForUpdate?: string;
  defaultValues: MilestoneFormValues;
  projects: Option[];
  users: Option[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const action =
    mode === "create"
      ? createMilestoneAction
      : updateMilestoneAction.bind(null, milestoneId ?? "", projectIdForUpdate ?? "");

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
          <DialogTitle>{mode === "create" ? "New milestone" : "Edit milestone"}</DialogTitle>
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
                que ya estaba elegido. El select queda gris porque un hito no se
                muda de proyecto; el valor lo lleva este campo.
              */}
              {mode === "edit" ? (
                <input type="hidden" name="projectId" value={defaultValues.projectId} />
              ) : null}
            </Field>

            <Field label="Name" htmlFor="name" required error={errors.name}>
              <Input id="name" name="name" defaultValue={defaultValues.name} autoFocus />
            </Field>

            <Field label="Description" htmlFor="description" error={errors.description}>
              <Textarea id="description" name="description" defaultValue={defaultValues.description} />
            </Field>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field label="Target date" htmlFor="targetDate" error={errors.targetDate}>
                <Input id="targetDate" name="targetDate" type="date" defaultValue={defaultValues.targetDate} />
              </Field>
              <Field label="Owner" htmlFor="ownerId" error={errors.ownerId}>
                <Select id="ownerId" name="ownerId" defaultValue={defaultValues.ownerId}>
                  <option value="">Unassigned</option>
                  {users.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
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
              {pending ? "Saving…" : mode === "create" ? "Create" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
