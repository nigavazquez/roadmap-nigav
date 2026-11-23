"use client";

import { useState, useTransition } from "react";
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { PhaseFormDialog } from "./phase-form-dialog";
import {
  deletePhaseAction,
  movePhaseAction,
} from "@/modules/phases/actions";
import { toPhaseFormValues } from "@/modules/phases/form-values";
import { formatHours } from "@/lib/utils";
import { CollapsibleMarkdown } from "@/components/shared/collapsible-markdown";

export function PhaseHeader({
  id,
  projectId,
  siblingProjects,
  name,
  description,
  taskCount,
  estimatedHours,
  estimatedCount,
  totalTaskCount,
  isFirst,
  isLast,
  canManage,
  onAddTask,
  expanded = true,
  onToggle,
}: {
  id: string;
  projectId: string;
  siblingProjects?: { id: string; name: string }[];
  name: string;
  description: string | null;
  /** Tareas de primer nivel (lo que se ve listado debajo). */
  taskCount: number;
  /** Horas sumadas de todas las tareas de la fase, subtareas incluidas. */
  estimatedHours: number | null;
  /** Cuántas tareas de la fase tienen estimación, sobre el total. */
  estimatedCount: number;
  totalTaskCount: number;
  isFirst: boolean;
  isLast: boolean;
  canManage: boolean;
  /** Alta de tarea dentro de esta fase, desde el encabezado. */
  onAddTask?: () => void;
  expanded?: boolean;
  onToggle?: () => void;
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [, startTransition] = useTransition();

  function move(direction: "up" | "down") {
    startTransition(() => {
      movePhaseAction(id, direction);
    });
  }

  return (
    <div className="flex items-start justify-between gap-2 px-2 py-2">
      {/* Mismo mecanismo que las tareas: el chevrón despliega. */}
      {onToggle && (
        <button
          type="button"
          onClick={onToggle}
          className="mt-0.5 shrink-0 text-muted-foreground hover:text-foreground"
          aria-expanded={expanded}
          aria-label={expanded ? "Colapsar fase" : "Desplegar fase"}
        >
          {expanded ? (
            <ChevronDown className="size-4" />
          ) : (
            <ChevronRight className="size-4" />
          )}
        </button>
      )}
      <div className="min-w-0 flex-1">
        {/* El nombre de la fase queda solo: es el ancla de la sección. */}
        <h3 className="truncate text-sm font-semibold uppercase tracking-wide text-foreground">
          {name}
        </h3>
        {/*
          Oculta por completo: la descripción de la fase es contexto, no
          contenido, y visible mete un párrafo entre el nombre de la fase y sus
          tareas cada vez que se recorre el proyecto.
        */}
        {description && (
          <CollapsibleMarkdown
            text={description}
            className="max-w-3xl text-xs text-muted-foreground"
            mode="hidden"
            label="description"
          />
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {/* Métricas: informan, así que no compiten con el nombre. */}
        <span className="text-xs tabular-nums text-muted-foreground">
          {taskCount} {taskCount === 1 ? "task" : "tasks"}
        </span>
        {estimatedHours != null && estimatedHours > 0 && (
          <span
            className="rounded-full bg-muted px-2 text-xs font-medium tabular-nums text-foreground"
            title="Sum of the estimated hours of this phase's tasks, subtasks included."
          >
            {formatHours(estimatedHours)}
          </span>
        )}
        {/*
          La cobertura no es un adorno: sin ella un total de horas se lee como
          si estuviera completo cuando puede venir de 3 tareas de 18.
        */}
        {estimatedCount < totalTaskCount && (
          <span
            className="text-xs text-muted-foreground"
            title={`${totalTaskCount - estimatedCount} of ${totalTaskCount} tasks have no hours entered.`}
          >
            {estimatedCount}/{totalTaskCount} estimadas
          </span>
        )}

        {canManage && onAddTask && (
          <Button
            variant="ghost"
            size="icon"
            aria-label="New task in this phase"
            title="New task in this phase"
            onClick={onAddTask}
          >
            <Plus className="size-4" />
          </Button>
        )}
      </div>

      {canManage && (
        <div className="flex shrink-0 items-center">
          <Button variant="ghost" size="icon" aria-label="Move phase up" disabled={isFirst} onClick={() => move("up")}>
            <ChevronUp className="size-4" />
          </Button>
          <Button variant="ghost" size="icon" aria-label="Move phase down" disabled={isLast} onClick={() => move("down")}>
            <ChevronDown className="size-4" />
          </Button>
          <Button variant="ghost" size="icon" aria-label="Edit phase" onClick={() => setEditOpen(true)}>
            <Pencil className="size-4" />
          </Button>
          <Button variant="ghost" size="icon" aria-label="Delete phase" className="text-[var(--sem-red)]" onClick={() => setDeleteOpen(true)}>
            <Trash2 className="size-4" />
          </Button>
        </div>
      )}

      {editOpen && (
        <PhaseFormDialog
          mode="edit"
          phaseId={id}
          projectId={projectId}
          siblingProjects={siblingProjects}
          defaultValues={toPhaseFormValues({ name, description })}
          open={editOpen}
          onOpenChange={setEditOpen}
        />
      )}
      {deleteOpen && (
        <ConfirmDialog
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          title="Delete phase"
          description={`Delete phase “${name}”? Its tasks are not deleted: they end up as “No phase”.`}
          confirmLabel="Delete"
          action={deletePhaseAction.bind(null, id, projectId)}
        />
      )}
    </div>
  );
}
