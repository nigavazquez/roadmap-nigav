"use client";

import { useActionState, useEffect } from "react";
import { TriangleAlert } from "lucide-react";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { initialActionState, type ActionState } from "@/lib/action-state";
import { useActionToast } from "@/components/ui/toast";

type ConfirmAction = (
  prev: ActionState,
  formData: FormData
) => Promise<ActionState>;

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirmar",
  action,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  action: ConfirmAction;
}) {
  const [state, formAction, pending] = useActionState(
    action,
    initialActionState
  );
  useActionToast(state);

  useEffect(() => {
    if (state.ok) onOpenChange(false);
  }, [state.ok, onOpenChange]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-full tone-danger">
              <TriangleAlert className="size-4" aria-hidden />
            </span>
            {title}
          </DialogTitle>
        </DialogHeader>
        <DialogBody>
          <p className="text-sm text-muted-foreground">{description}</p>
          {state.message && !state.ok && (
            <p className="mt-3 rounded-md border tone-danger px-3 py-2 text-sm">
              {state.message}
            </p>
          )}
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
          <form action={formAction}>
            <Button type="submit" variant="danger" disabled={pending}>
              {pending ? "Processing…" : confirmLabel}
            </Button>
          </form>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
