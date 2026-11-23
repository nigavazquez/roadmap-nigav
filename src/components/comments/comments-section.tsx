"use client";

import { useActionState, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { initialActionState } from "@/lib/action-state";
import {
  createProjectCommentAction,
  createTaskCommentAction,
  deleteCommentAction,
} from "@/modules/comments/actions";
import { formatDateTime } from "@/lib/dates";
import { useActionToast, useOnActionSuccess } from "@/components/ui/toast";

export interface CommentAuthor {
  id: string;
  name: string | null;
  email: string;
}

export interface CommentNodeVM {
  id: string;
  content: string;
  createdAt: string;
  author: CommentAuthor;
  replies: Omit<CommentNodeVM, "replies">[];
}

function initials(a: CommentAuthor): string {
  const src = a.name?.trim() || a.email;
  const parts = src.split(/[\s@.]+/).filter(Boolean);
  return (parts[0]?.[0] ?? "?").concat(parts[1]?.[0] ?? "").toUpperCase();
}

/**
 * Sobre qué se comenta. Un solo componente para proyecto y tarea: lo único que
 * cambia es a qué acción de servidor se llama, y duplicarlo habría garantizado
 * que en algún momento uno de los dos se quede sin un arreglo que el otro sí
 * recibió.
 */
export type CommentTargetVM =
  | { projectId: string }
  | { taskId: string };

function actionFor(target: CommentTargetVM) {
  return "projectId" in target
    ? createProjectCommentAction.bind(null, target.projectId)
    : createTaskCommentAction.bind(null, target.taskId);
}

function CommentForm({
  target,
  parentId,
  onDone,
  onChanged,
  compact,
}: {
  target: CommentTargetVM;
  parentId?: string;
  onDone?: () => void;
  /** Avisa que la lista cambió, para quien la tenga cacheada. Ver `CommentsSection`. */
  onChanged?: () => void;
  compact?: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    actionFor(target),
    initialActionState
  );
  useActionToast(state);
  const ref = useRef<HTMLFormElement>(null);

  useOnActionSuccess(state, () => {
    ref.current?.reset();
    onDone?.();
    onChanged?.();
  });

  return (
    <form ref={ref} action={formAction} className="space-y-2">
      {parentId && <input type="hidden" name="parentId" value={parentId} />}
      <Textarea
        name="content"
        placeholder={
          compact ? "Write a reply…" : "Write a comment… (mention with @name)"
        }
        className={compact ? "min-h-16" : ""}
        required
      />
      {state.message && !state.ok && (
        <p className="text-xs text-[var(--sem-red)]">{state.message}</p>
      )}
      <div className="flex justify-end gap-2">
        {onDone && (
          <Button type="button" variant="ghost" size="sm" onClick={onDone} disabled={pending}>
            Cancel
          </Button>
        )}
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Sending…" : parentId ? "Responder" : "Comentar"}
        </Button>
      </div>
    </form>
  );
}

function DeleteCommentButton({
  id,
  onChanged,
}: {
  id: string;
  onChanged?: () => void;
}) {
  const [guardado, formAction, pending] = useActionState(
    deleteCommentAction.bind(null, id),
    initialActionState
  );
  useActionToast(guardado);
  useOnActionSuccess(guardado, () => onChanged?.());

  return (
    <form action={formAction}>
      <Button type="submit" variant="ghost" size="icon" aria-label="Delete comment" disabled={pending}>
        <Trash2 className="size-3.5" />
      </Button>
    </form>
  );
}

function CommentView({
  comment,
  target,
  canComment,
  canModerate,
  currentUserId,
  onChanged,
  isReply,
}: {
  comment: CommentNodeVM | Omit<CommentNodeVM, "replies">;
  target: CommentTargetVM;
  canComment: boolean;
  canModerate: boolean;
  currentUserId: string;
  onChanged?: () => void;
  isReply?: boolean;
}) {
  const [replying, setReplying] = useState(false);
  const canDelete = canModerate || comment.author.id === currentUserId;
  const replies = "replies" in comment ? comment.replies : [];

  return (
    <div className={isReply ? "" : "border-b border-border pb-4 last:border-b-0"}>
      <div className="flex items-start gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-medium text-primary">
          {initials(comment.author)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">
              {comment.author.name ?? comment.author.email}
            </span>
            <span className="text-xs text-muted-foreground">
              {formatDateTime(comment.createdAt)}
            </span>
            {canDelete && (
              <span className="ml-auto">
                <DeleteCommentButton id={comment.id} onChanged={onChanged} />
              </span>
            )}
          </div>
          <p className="whitespace-pre-line text-sm">{comment.content}</p>

          {!isReply && canComment && (
            <button
              type="button"
              onClick={() => setReplying((v) => !v)}
              className="mt-1 text-xs text-primary hover:underline"
            >
              Responder
            </button>
          )}

          {replying && (
            <div className="mt-2">
              <CommentForm
                target={target}
                parentId={comment.id}
                onDone={() => setReplying(false)}
                onChanged={onChanged}
                compact
              />
            </div>
          )}

          {replies.length > 0 && (
            <div className="mt-3 space-y-3 border-l border-border pl-3">
              {replies.map((r) => (
                <CommentView
                  key={r.id}
                  comment={r}
                  target={target}
                  canComment={canComment}
                  canModerate={canModerate}
                  currentUserId={currentUserId}
                  onChanged={onChanged}
                  isReply
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function CommentsSection({
  target,
  comments,
  canComment,
  canModerate,
  currentUserId,
  onChanged,
}: {
  target: CommentTargetVM;
  comments: CommentNodeVM[];
  canComment: boolean;
  canModerate: boolean;
  currentUserId: string;
  /**
   * Se llama cuando la lista cambió —se publicó o se borró un comentario—.
   *
   * Hace falta sólo para quien tiene los comentarios **cacheados del lado del
   * cliente**, como el panel de tarea: ahí el detalle se pide una vez con una
   * acción de servidor y queda en estado, así que `revalidatePath` refresca la
   * página de atrás pero no ese estado, y el comentario recién escrito no
   * aparecía hasta cerrar y reabrir el modal.
   *
   * En la página de proyecto no se pasa: ahí los comentarios los trae el
   * servidor en cada render y la revalidación alcanza.
   */
  onChanged?: () => void;
}) {
  return (
    <div className="space-y-4">
      {canComment && <CommentForm target={target} onChanged={onChanged} />}
      {comments.length === 0 ? (
        <p className="text-sm text-muted-foreground">No comments yet.</p>
      ) : (
        <div className="space-y-4">
          {comments.map((c) => (
            <CommentView
              key={c.id}
              comment={c}
              target={target}
              canComment={canComment}
              canModerate={canModerate}
              currentUserId={currentUserId}
              onChanged={onChanged}
            />
          ))}
        </div>
      )}
    </div>
  );
}
