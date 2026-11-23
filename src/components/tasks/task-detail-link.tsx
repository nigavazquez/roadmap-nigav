"use client";

import { useState } from "react";
import { Lock } from "lucide-react";
import { TaskPanelHost } from "./task-panel-host";

/**
 * Título de tarea que abre su panel, para el listado global.
 *
 * Recibe sólo el id: el detalle —y las listas que hacen falta para editarlo—
 * se piden al abrir. Antes la página armaba el detalle completo de cada fila y
 * lo mandaba al cliente por las dudas, para algo que se abre en una fila de
 * cada tantas.
 */
export function TaskDetailLink({
  taskId,
  title,
  completed,
  parentTitle,
  blockerReason,
}: {
  taskId: string;
  title: string;
  completed: boolean;
  parentTitle: string | null;
  blockerReason: string | null;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="max-w-[320px]">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`block max-w-full truncate text-left hover:underline ${
          completed ? "text-muted-foreground line-through" : "font-medium"
        }`}
        title={title}
      >
        {parentTitle && <span className="text-muted-foreground">↳ </span>}
        {title}
      </button>

      {parentTitle && (
        <span className="block truncate text-xs text-muted-foreground" title={parentTitle}>
          subtarea de {parentTitle}
        </span>
      )}

      {blockerReason && (
        <span
          className="mt-0.5 flex items-start gap-1 text-xs text-[var(--tone-danger-fg)]"
          title={blockerReason}
        >
          <Lock className="mt-0.5 size-3 shrink-0" aria-hidden />
          <span className="truncate">{blockerReason}</span>
        </span>
      )}

      {open && <TaskPanelHost taskId={taskId} onClose={() => setOpen(false)} />}
    </div>
  );
}
