"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, LockOpen } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/shared/field";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { initialActionState } from "@/lib/action-state";
import { useActionToast } from "@/components/ui/toast";
import {
  closeRoundAction,
  reopenRoundAction,
} from "@/modules/wishlist-rounds/actions";

export function RoundActions({
  roundId,
  isClosed,
  itemCount,
}: {
  roundId: string;
  isClosed: boolean;
  itemCount: number;
}) {
  const [confirmClose, setConfirmClose] = useState(false);
  const [reopen, setReopen] = useState(false);

  if (isClosed) {
    return (
      <>
        <Button variant="outline" size="sm" onClick={() => setReopen(true)}>
          <LockOpen /> Reopen
        </Button>
        {reopen && (
          <ReopenDialog roundId={roundId} open onOpenChange={setReopen} />
        )}
      </>
    );
  }

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setConfirmClose(true)}>
        <Lock /> Close intake
      </Button>
      <ConfirmDialog
        open={confirmClose}
        onOpenChange={setConfirmClose}
        title="Close intake?"
        description={`The ${itemCount} requests in this round become immutable: no new ones can be filed and the existing ones cannot be edited. Reopening later is possible, but it asks for a reason that gets recorded.`}
        confirmLabel="Close intake"
        action={closeRoundAction.bind(null, roundId)}
      />
    </>
  );
}

/**
 * Reabrir pide el motivo, y el botón no se habilita hasta que hay texto.
 *
 * Es la misma forma que tiene bloquear una tarea, y por la misma razón: un campo
 * obligatorio que acepta cualquier cosa es un campo opcional con más pasos.
 */
function ReopenDialog({
  roundId,
  open,
  onOpenChange,
}: {
  roundId: string;
  open: boolean;
  onOpenChange: (next: boolean) => void;
}) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [state, formAction, pending] = useActionState(
    reopenRoundAction.bind(null, roundId),
    initialActionState
  );
  useActionToast(state);

  useEffect(() => {
    if (state.ok) {
      onOpenChange(false);
      router.refresh();
    }
  }, [state.ok, onOpenChange, router]);

  const invalid = reason.trim().length < 10;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form action={formAction} className="flex min-h-0 flex-col">
          <DialogHeader>
            <DialogTitle>Reopen intake</DialogTitle>
            <DialogDescription>
              It records who reopened it, when and why. The history keeps every reopening, not just the last one.
            </DialogDescription>
          </DialogHeader>

          <DialogBody>
            <Field
              label="Reason"
              htmlFor="reason"
              required
              error={state.errors?.reason}
              hint="For example: «three Finance requests came in after the close»."
            >
              <Textarea
                id="reason"
                name="reason"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
              />
            </Field>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending || invalid}>
              {pending ? "Reopening…" : "Reopen"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
