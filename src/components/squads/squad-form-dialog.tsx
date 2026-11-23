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
import { Field } from "@/components/shared/field";
import { Select } from "@/components/ui/select";
import { CAPACITY_MODEL_LABELS, toOptions } from "@/config/enums";
import { TRIBES } from "@/config/squads";
import { initialActionState } from "@/lib/action-state";
import {
  createSquadAction,
  updateSquadAction,
} from "@/modules/squads/actions";
import type { SquadFormValues } from "@/modules/squads/form-values";
import { useActionToast } from "@/components/ui/toast";

export function SquadFormDialog({
  mode,
  squadId,
  defaultValues,
  open,
  onOpenChange,
}: {
  mode: "create" | "edit";
  squadId?: string;
  defaultValues: SquadFormValues;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const action =
    mode === "create"
      ? createSquadAction
      : updateSquadAction.bind(null, squadId ?? "");

  const [state, formAction, pending] = useActionState(
    action,
    initialActionState
  );
  useActionToast(state);

  useEffect(() => {
    if (state.ok) onOpenChange(false);
  }, [state.ok, onOpenChange]);

  const errors = state.errors ?? {};
  // Tribus conocidas + las ya guardadas que no estén en el catálogo.
  const tribeOptions = Array.from(
    new Set([...TRIBES, ...defaultValues.tribes])
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {mode === "create" ? "New squad" : "Edit squad"}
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
                placeholder="e.g. Cloud"
                autoFocus
              />
            </Field>

            <Field label="Tribes" htmlFor="tribes" error={errors.tribes}>
              <div className="flex flex-col gap-1.5">
                {tribeOptions.map((tribe) => (
                  <label key={tribe} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      name="tribes"
                      value={tribe}
                      defaultChecked={defaultValues.tribes.includes(tribe)}
                    />
                    {tribe}
                  </label>
                ))}
              </div>
            </Field>

            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="isActive"
                defaultChecked={defaultValues.isActive}
              />
              Squad activo
            </label>

            <div className="grid grid-cols-2 gap-4">
              <Field
                label="Capacity model"
                htmlFor="capacityModel"
                error={errors.capacityModel}
                hint="Human attention is for squads working with AI agents in parallel."
              >
                <Select
                  id="capacityModel"
                  name="capacityModel"
                  defaultValue={defaultValues.capacityModel}
                >
                  {toOptions(CAPACITY_MODEL_LABELS).map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              </Field>
              <Field
                label="WIP limit"
                htmlFor="wipLimit"
                error={errors.wipLimit}
                hint="Work items in progress per person, in attention mode."
              >
                <Input
                  id="wipLimit"
                  name="wipLimit"
                  type="number"
                  min="1"
                  max="20"
                  step="1"
                  defaultValue={defaultValues.wipLimit}
                />
              </Field>
            </div>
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
                  ? "Create squad"
                  : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
