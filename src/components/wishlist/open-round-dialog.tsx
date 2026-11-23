"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus } from "lucide-react";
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
import { Select } from "@/components/ui/select";
import { Field } from "@/components/shared/field";
import { initialActionState } from "@/lib/action-state";
import { useActionToast } from "@/components/ui/toast";
import { openRoundAction } from "@/modules/wishlist-rounds/actions";
import { QUARTER_LABELS } from "@/config/enums";

const QUARTERS = Object.keys(QUARTER_LABELS);

export function OpenRoundButton({ tribes }: { tribes: string[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <CalendarPlus /> Open round
      </Button>
      {open && (
        <OpenRoundDialog tribes={tribes} open onOpenChange={setOpen} />
      )}
    </>
  );
}

function currentQuarter(): string {
  return QUARTERS[Math.floor(new Date().getMonth() / 3)];
}

export function OpenRoundDialog({
  tribes,
  open,
  onOpenChange,
}: {
  tribes: string[];
  open: boolean;
  onOpenChange: (next: boolean) => void;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(
    openRoundAction,
    initialActionState
  );
  useActionToast(state);

  useEffect(() => {
    if (state.ok) {
      onOpenChange(false);
      router.refresh();
    }
  }, [state.ok, onOpenChange, router]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form action={formAction} className="flex min-h-0 flex-col">
          <DialogHeader>
            <DialogTitle>Open the intake round</DialogTitle>
            <DialogDescription>
              While it is open, anyone can file requests for this tribe. You close it when the collecting is done.
            </DialogDescription>
          </DialogHeader>

          <DialogBody className="space-y-4">
            <Field label="Tribe" htmlFor="tribe" required error={state.errors?.tribe}>
              <Select id="tribe" name="tribe" defaultValue={tribes[0] ?? ""} required>
                {tribes.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Year" htmlFor="year" required error={state.errors?.year}>
                <Select
                  id="year"
                  name="year"
                  defaultValue={String(new Date().getFullYear())}
                >
                  {[0, 1].map((d) => {
                    const y = new Date().getFullYear() + d;
                    return (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    );
                  })}
                </Select>
              </Field>

              <Field
                label="Quarter"
                htmlFor="quarter"
                required
                error={state.errors?.quarter}
              >
                <Select id="quarter" name="quarter" defaultValue={currentQuarter()}>
                  {QUARTERS.map((q) => (
                    <option key={q} value={q}>
                      {q}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Opening…" : "Open round"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
