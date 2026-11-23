"use client";

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { getTaskDetailAction } from "@/modules/tasks/actions";
import type { TaskDetail } from "@/modules/tasks/detail";
import { TaskPanel } from "./task-panel";

/**
 * Trae el detalle de una tarea y abre su panel.
 *
 * El detalle se pide al abrir y no viaja con cada fila: el Gantt son cientos de
 * filas y el listado va paginado, y casi ninguna se abre. Antes esto sólo valía
 * para el Gantt —las demás vistas armaban el detalle fila por fila y lo
 * mandaban al cliente por las dudas—, así que ahora todas piden igual y el
 * panel recibe siempre lo mismo, incluida la lista de fases, sprints y personas
 * que necesita para poder editar.
 *
 * El panel se muestra enseguida con el armazón cargando: aparecer recién cuando
 * responde el servidor deja el click sin respuesta y da la sensación de que no
 * pasó nada.
 */
export function TaskPanelHost({
  taskId,
  onClose,
}: {
  taskId: string;
  onClose: () => void;
}) {
  // El resultado guarda de qué tarea es. Así, si el panel pasa de una tarea a
  // otra sin desmontarse, lo viejo no se muestra mientras llega lo nuevo, y no
  // hace falta limpiar el estado desde el efecto.
  const [loaded, setLoaded] = useState<{ id: string; detail: TaskDetail } | null>(null);
  const [failed, setFailed] = useState<{ id: string; message: string } | null>(null);

  const detail = loaded?.id === taskId ? loaded.detail : null;
  const error = failed?.id === taskId ? failed.message : null;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await getTaskDetailAction(taskId);
      if (cancelled) return;
      if (result.ok) setLoaded({ id: taskId, detail: result.detail });
      else setFailed({ id: taskId, message: result.message });
    })();
    return () => {
      cancelled = true;
    };
  }, [taskId]);

  if (detail) {
    return (
      <TaskPanel
        detail={detail}
        open
        onOpenChange={(next) => {
          if (!next) onClose();
        }}
      />
    );
  }

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      {/* Del mismo ancho que la ficha, para que al llegar no salte el tamaño. */}
      <DialogContent className="max-w-5xl" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle className="text-base font-semibold">
            {error ? "Could not open the task" : "Loading the task…"}
          </DialogTitle>
        </DialogHeader>
        <DialogBody>
          {error ? (
            <p role="alert" className="text-sm text-[var(--tone-danger-fg)]">
              {error}
            </p>
          ) : (
            <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_20rem]">
              <div className="space-y-3">
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-32 w-full" />
              </div>
              <Skeleton className="h-56 w-full" />
            </div>
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
