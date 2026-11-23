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
import { initialActionState } from "@/lib/action-state";
import {
  createPhaseAction,
  updatePhaseAction,
} from "@/modules/phases/actions";
import type { PhaseFormValues } from "@/modules/phases/form-values";
import { useActionToast } from "@/components/ui/toast";

export function PhaseFormDialog({
  mode,
  phaseId,
  projectId,
  defaultValues,
  siblingProjects = [],
  open,
  onOpenChange,
}: {
  mode: "create" | "edit";
  phaseId?: string;
  projectId: string;
  defaultValues: PhaseFormValues;
  /**
   * Los otros proyectos del mismo roadmap, para poder mudar la fase. Vacío
   * cuando el roadmap tiene un solo proyecto: entonces no hay a dónde moverla y
   * el selector no aparece.
   */
  siblingProjects?: { id: string; name: string }[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const action =
    mode === "create"
      ? createPhaseAction.bind(null, projectId)
      : updatePhaseAction.bind(null, phaseId ?? "", projectId);

  const [state, formAction, pending] = useActionState(action, initialActionState);
  useActionToast(state);

  useEffect(() => {
    if (state.ok) onOpenChange(false);
  }, [state.ok, onOpenChange]);

  const errors = state.errors ?? {};

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "New phase" : "Edit phase"}</DialogTitle>
        </DialogHeader>
        <form action={formAction} className="flex min-h-0 flex-col">
          <DialogBody className="space-y-4">
            {state.message && !state.ok && (
              <p className="rounded-md border tone-danger px-3 py-2 text-sm">{state.message}</p>
            )}
            <Field label="Name" htmlFor="name" required error={errors.name}>
              <Input id="name" name="name" defaultValue={defaultValues.name} placeholder="e.g. Kickoff and scope" autoFocus />
            </Field>
            <Field label="Description" htmlFor="description" error={errors.description}>
              <Textarea id="description" name="description" defaultValue={defaultValues.description} />
            </Field>
            {mode === "edit" && siblingProjects.length > 0 && (
              <Field
                label="Project"
                htmlFor="targetProjectId"
                error={errors.targetProjectId}
              >
                <Select
                  id="targetProjectId"
                  name="targetProjectId"
                  defaultValue={projectId}
                >
                  {siblingProjects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
                <p className="mt-1 text-xs text-muted-foreground">
                  Changing it moves the phase and its tasks to that project.
                </p>
              </Field>
            )}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : mode === "create" ? "Create phase" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
