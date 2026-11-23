"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { TaskPanelHost } from "./task-panel-host";

/**
 * Etiqueta que abre el panel de una tarea **sin salir de la página**.
 *
 * La usa el Gantt. Antes el panel era un modal de sólo lectura y su botón
 * Editar navegaba al proyecto, porque editar necesitaba las fases y la lista de
 * personas y eso no estaba cargado acá. Ahora esas listas vienen con el
 * detalle, así que se edita en el lugar y el Gantt queda a la vista al costado.
 */
export function TaskDetailOpener({
  taskId,
  className,
  title,
  children,
}: {
  taskId: string;
  className?: string;
  title?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(className, "text-left hover:underline")}
        title={title}
      >
        {children}
      </button>

      {open && <TaskPanelHost taskId={taskId} onClose={() => setOpen(false)} />}
    </>
  );
}
