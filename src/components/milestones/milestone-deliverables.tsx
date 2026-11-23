"use client";

import { useActionState, useState, useTransition } from "react";
import { ExternalLink, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { initialActionState } from "@/lib/action-state";
import {
  addDeliverableAction,
  removeDeliverableAction,
  toggleDeliverableAction,
} from "@/modules/milestones/actions";
import { useActionToast } from "@/components/ui/toast";

export interface DeliverableItem {
  id: string;
  name: string;
  evidenceUrl: string | null;
  isDone: boolean;
}

function RemoveButton({
  deliverableId,
  milestoneId,
}: {
  deliverableId: string;
  milestoneId: string;
}) {
  const [guardado, formAction, pending] = useActionState(
    removeDeliverableAction.bind(null, deliverableId, milestoneId),
    initialActionState
  );
  useActionToast(guardado);
  return (
    <form action={formAction}>
      <Button type="submit" variant="ghost" size="icon" aria-label="Remove" disabled={pending}>
        <X />
      </Button>
    </form>
  );
}

export function MilestoneDeliverables({
  milestoneId,
  deliverables,
  canManage,
}: {
  milestoneId: string;
  deliverables: DeliverableItem[];
  canManage: boolean;
}) {
  const [addState, addAction, adding] = useActionState(
    addDeliverableAction.bind(null, milestoneId),
    initialActionState
  );
  useActionToast(addState);
  const [, startTransition] = useTransition();
  const [pendingId, setPendingId] = useState<string | null>(null);

  function onToggle(id: string, isDone: boolean) {
    setPendingId(id);
    startTransition(async () => {
      await toggleDeliverableAction(id, milestoneId, isDone);
      setPendingId(null);
    });
  }

  return (
    <div className="space-y-2">
      {deliverables.length === 0 ? (
        <p className="text-xs text-muted-foreground">No deliverables.</p>
      ) : (
        <ul className="space-y-1">
          {deliverables.map((d) => (
            <li key={d.id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={d.isDone}
                disabled={!canManage || pendingId === d.id}
                onChange={(e) => onToggle(d.id, e.target.checked)}
                className="size-4 accent-[var(--primary)]"
              />
              <span className={d.isDone ? "text-muted-foreground line-through" : ""}>
                {d.name}
              </span>
              {d.evidenceUrl && (
                <a
                  href={d.evidenceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary hover:underline"
                  aria-label="View evidence"
                >
                  <ExternalLink className="size-3.5" />
                </a>
              )}
              {canManage && (
                <span className="ml-auto">
                  <RemoveButton deliverableId={d.id} milestoneId={milestoneId} />
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      {canManage && (
        <form action={addAction} className="flex items-end gap-2 pt-1">
          <Input name="name" placeholder="New deliverable" className="h-8 flex-1" aria-label="Deliverable name" />
          <Input name="evidenceUrl" placeholder="Evidence URL (optional)" className="h-8 flex-1" aria-label="Evidence URL" />
          <Button type="submit" size="icon" aria-label="Add" disabled={adding}>
            <Plus />
          </Button>
        </form>
      )}
      {addState.message && !addState.ok && (
        <p className="text-xs text-[var(--sem-red)]">{addState.message}</p>
      )}
    </div>
  );
}
