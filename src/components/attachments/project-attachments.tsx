"use client";

import { useActionState, useEffect, useRef } from "react";
import { ExternalLink, Link2, Paperclip, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { initialActionState } from "@/lib/action-state";
import {
  addProjectAttachmentAction,
  deleteAttachmentAction,
} from "@/modules/attachments/actions";
import { useActionToast } from "@/components/ui/toast";

export interface AttachmentItem {
  id: string;
  url: string;
  fileName: string | null;
}

function RemoveButton({ id }: { id: string }) {
  const [guardado, formAction, pending] = useActionState(
    deleteAttachmentAction.bind(null, id),
    initialActionState
  );
  useActionToast(guardado);
  return (
    <form action={formAction}>
      <Button type="submit" variant="ghost" size="icon" aria-label="Remove attachment" disabled={pending}>
        <X className="size-3.5" />
      </Button>
    </form>
  );
}

export function ProjectAttachments({
  projectId,
  attachments,
  canManage,
}: {
  projectId: string;
  attachments: AttachmentItem[];
  canManage: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    addProjectAttachmentAction.bind(null, projectId),
    initialActionState
  );
  useActionToast(state);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state.ok]);

  return (
    <div className="space-y-3">
      {attachments.length === 0 ? (
        <p className="text-sm text-muted-foreground">No links or evidence.</p>
      ) : (
        <ul className="space-y-1.5">
          {attachments.map((a) => (
            <li key={a.id} className="flex items-center gap-2 text-sm">
              <Link2 className="size-4 shrink-0 text-muted-foreground" />
              <a
                href={a.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-w-0 flex-1 items-center gap-1 truncate text-primary hover:underline"
              >
                <span className="truncate">{a.fileName || a.url}</span>
                <ExternalLink className="size-3 shrink-0" />
              </a>
              {canManage && <RemoveButton id={a.id} />}
            </li>
          ))}
        </ul>
      )}

      {canManage && (
        <form ref={ref} action={formAction} className="space-y-2 pt-1">
          <Input name="url" type="url" placeholder="https://… (link or evidence)" className="h-8" />
          <div className="flex items-center gap-2">
            <Input name="fileName" placeholder="Name (optional)" className="h-8 flex-1" />
            <Button type="submit" size="sm" disabled={pending}>
              <Paperclip />
              Add
            </Button>
          </div>
          {state.message && !state.ok && (
            <p className="text-xs text-[var(--sem-red)]">{state.message}</p>
          )}
        </form>
      )}
    </div>
  );
}
