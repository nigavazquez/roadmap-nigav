"use client";

import { useState } from "react";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/shared/field";
import type { Option } from "@/modules/projects/form-values";

export interface BlockInput {
  description: string;
  ownerId?: string;
  expectedResolutionAt?: string;
}

/**
 * Se abre al soltar una tarjeta en "Bloqueado". El motivo es obligatorio: una
 * tarea bloqueada sin explicación no le sirve a nadie, y si el dato no se pide
 * en el momento no se carga nunca.
 *
 * Cancelar devuelve la tarjeta a su columna original (lo resuelve el tablero).
 */
export function BlockTaskDialog({
  open,
  taskTitle,
  users,
  pending,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  taskTitle: string;
  users: Option[];
  pending: boolean;
  onCancel: () => void;
  onConfirm: (input: BlockInput) => void;
}) {
  const [description, setDescription] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [expectedResolutionAt, setExpected] = useState("");
  const [touched, setTouched] = useState(false);

  const invalid = description.trim() === "";

  function confirm() {
    setTouched(true);
    if (invalid) return;
    onConfirm({
      description: description.trim(),
      ownerId: ownerId || undefined,
      expectedResolutionAt: expectedResolutionAt || undefined,
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>What is blocking this task?</DialogTitle>
          <DialogDescription className="line-clamp-2">{taskTitle}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <Field
            label="Reason"
            htmlFor="block-description"
            required
            error={touched && invalid ? "Say what is blocking the task." : undefined}
            hint="It is recorded as a project blocker and shows up in the executive summary."
          >
            <Textarea
              id="block-description"
              rows={3}
              value={description}
              autoFocus
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. waiting for access to the Dataform SA (requested from IT)"
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Who unblocks" htmlFor="block-owner">
              <Select
                id="block-owner"
                value={ownerId}
                onChange={(e) => setOwnerId(e.target.value)}
              >
                <option value="">Unassigned</option>
                {users.map((u) => (
                  <option key={u.value} value={u.value}>
                    {u.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="By when" htmlFor="block-expected">
              <Input
                id="block-expected"
                type="date"
                value={expectedResolutionAt}
                onChange={(e) => setExpected(e.target.value)}
              />
            </Field>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={confirm} disabled={pending}>
            {pending ? "Saving…" : "Bloquear"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
