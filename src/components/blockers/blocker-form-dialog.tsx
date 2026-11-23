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
import { BLOCKER_STATUS_LABELS, toOptions } from "@/config/enums";
import { initialActionState } from "@/lib/action-state";
import {
  createBlockerAction,
  updateBlockerAction,
} from "@/modules/blockers/actions";
import type { BlockerFormValues } from "@/modules/blockers/form-values";
import type { Option } from "@/modules/projects/form-values";
import { useActionToast } from "@/components/ui/toast";

const STATUS_OPTIONS = toOptions(BLOCKER_STATUS_LABELS);

export function BlockerFormDialog({
  mode,
  blockerId,
  projectIdForUpdate,
  defaultValues,
  projects,
  users,
  open,
  onOpenChange,
}: {
  mode: "create" | "edit";
  blockerId?: string;
  projectIdForUpdate?: string;
  defaultValues: BlockerFormValues;
  projects: Option[];
  users: Option[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const action =
    mode === "create"
      ? createBlockerAction
      : updateBlockerAction.bind(null, blockerId ?? "", projectIdForUpdate ?? "");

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
            {mode === "create" ? "New blocker" : "Edit blocker"}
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
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </Select>
            </Field>

            <Field label="Description" htmlFor="description" required error={errors.description}>
              <Textarea id="description" name="description" defaultValue={defaultValues.description} autoFocus />
            </Field>

            <Field label="Impact" htmlFor="impact" error={errors.impact}>
              <Textarea id="impact" name="impact" defaultValue={defaultValues.impact} />
            </Field>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Who resolves it" htmlFor="ownerId" error={errors.ownerId}>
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
              <Field label="Detected on" htmlFor="detectedAt" error={errors.detectedAt}>
                <Input id="detectedAt" name="detectedAt" type="date" defaultValue={defaultValues.detectedAt} />
              </Field>
              <Field label="Expected resolution" htmlFor="expectedResolutionAt" error={errors.expectedResolutionAt}>
                <Input id="expectedResolutionAt" name="expectedResolutionAt" type="date" defaultValue={defaultValues.expectedResolutionAt} />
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
