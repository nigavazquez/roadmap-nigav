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
import {
  ADHOC_STATUS_LABELS,
  PRIORITY_LABELS,
  toOptions,
} from "@/config/enums";
import { initialActionState } from "@/lib/action-state";
import { createAdHocAction, updateAdHocAction } from "@/modules/requests/actions";
import type { AdHocFormValues } from "@/modules/requests/form-values";
import type { Option } from "@/modules/projects/form-values";
import { useActionToast } from "@/components/ui/toast";

const STATUS_OPTIONS = toOptions(ADHOC_STATUS_LABELS);
const PRIORITY_OPTIONS = toOptions(PRIORITY_LABELS);

export function RequestFormDialog({
  mode,
  requestId,
  defaultValues,
  projects,
  users,
  open,
  onOpenChange,
}: {
  mode: "create" | "edit";
  requestId?: string;
  defaultValues: AdHocFormValues;
  projects: Option[];
  users: Option[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const action =
    mode === "create"
      ? createAdHocAction
      : updateAdHocAction.bind(null, requestId ?? "");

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
          <DialogTitle>
            {mode === "create" ? "New urgent request" : "Edit request"}
          </DialogTitle>
        </DialogHeader>

        <form action={formAction} className="flex min-h-0 flex-col">
          <DialogBody className="space-y-4">
            {state.message && !state.ok && (
              <p className="rounded-md border tone-danger px-3 py-2 text-sm">
                {state.message}
              </p>
            )}

            <Field label="Title" htmlFor="title" required error={errors.title}>
              <Input id="title" name="title" defaultValue={defaultValues.title} autoFocus placeholder="What you were asked for" />
            </Field>

            <Field label="Description" htmlFor="description" error={errors.description}>
              <Textarea id="description" name="description" defaultValue={defaultValues.description} />
            </Field>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Requested by" htmlFor="requestedBy" error={errors.requestedBy}>
                <Input id="requestedBy" name="requestedBy" defaultValue={defaultValues.requestedBy} placeholder="Person or area" />
              </Field>
              <Field label="Affected project" htmlFor="projectId" error={errors.projectId}>
                <Select id="projectId" name="projectId" defaultValue={defaultValues.projectId}>
                  <option value="">None / general</option>
                  {projects.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Urgency" htmlFor="priority" required error={errors.priority}>
                <Select id="priority" name="priority" defaultValue={defaultValues.priority}>
                  {PRIORITY_OPTIONS.map((o) => (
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

            <Field
              label="Impact on the project"
              htmlFor="impact"
              error={errors.impact}
              hint="How it affects or compromises progress (to explain it in the summaries)."
            >
              <Textarea id="impact" name="impact" defaultValue={defaultValues.impact} />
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
              <Field label="Requested on" htmlFor="requestedAt" error={errors.requestedAt}>
                <Input id="requestedAt" name="requestedAt" type="date" defaultValue={defaultValues.requestedAt} />
              </Field>
              <Field label="Deadline" htmlFor="dueDate" error={errors.dueDate}>
                <Input id="dueDate" name="dueDate" type="date" defaultValue={defaultValues.dueDate} />
              </Field>
            </div>

            <Field
              label="Estimated hours"
              htmlFor="estimatedHours"
              error={errors.estimatedHours}
              hint="Rough effort this request consumes."
            >
              <Input id="estimatedHours" name="estimatedHours" type="number" min="0" step="0.5" defaultValue={defaultValues.estimatedHours} className="w-40" />
            </Field>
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
