"use client";

import { useState } from "react";
import { TaskTree, type TaskTreeNode } from "@/components/tasks/task-tree";
import { PhaseHeader } from "@/components/phases/phase-header";
import { CreatePhaseButton } from "@/components/phases/create-phase-button";
import { EmptyState } from "@/components/shared/empty-state";
import { ChevronDown, ChevronRight, ListTodo } from "lucide-react";
import type { Option } from "@/modules/projects/form-values";

export interface PhaseGroup {
  id: string;
  name: string;
  description: string | null;
  nodes: TaskTreeNode[];
  /** Horas sumadas de la fase (subtareas incluidas) y su cobertura. */
  estimatedHours: number | null;
  estimatedCount: number;
  totalTaskCount: number;
}

export function ProjectTasks({
  projectId,
  projectName,
  phases,
  sprints = [],
  unphased,
  users,
  phaseOptions,
  siblingProjects,
  canManage,
  canContribute,
  currentUserId,
  openTaskId,
}: {
  projectId: string;
  projectName: string;
  phases: PhaseGroup[];
  sprints?: Option[];
  unphased: TaskTreeNode[];
  users: Option[];
  phaseOptions: Option[];
  /** Otros proyectos del mismo roadmap, para poder mudar una fase. */
  siblingProjects?: { id: string; name: string }[];
  canManage: boolean;
  canContribute: boolean;
  currentUserId: string;
  /** Tarea a abrir al entrar, desde un enlace del Gantt. */
  openTaskId?: string;
}) {
  // Qué fase pidió el alta de tarea desde su encabezado.
  const [addingIn, setAddingIn] = useState<string | null>(null);
  // Fases colapsadas. Se guarda lo cerrado y no lo abierto, así una fase nueva
  // aparece desplegada sin tocar nada.
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const hasPhases = phases.length > 0;
  const empty = !hasPhases && unphased.length === 0;

  /** Id de la sección "No phase", que se colapsa como una fase más. */
  const UNPHASED = "__sin-fase__";
  const sections = [...phases.map((p) => p.id), ...(unphased.length ? [UNPHASED] : [])];

  const toggle = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const expandAll = () => setCollapsed(new Set());
  const collapseAll = () => setCollapsed(new Set(sections));

  return (
    <div className="space-y-6">
      {/*
        La deuda queda a la vista en vez de reorganizarse sola: son tareas que
        se crearon antes de que la fase fuera obligatoria.
      */}
      {canManage && unphased.length > 0 && (
        <p className="rounded-md tone-warning px-3 py-1.5 text-sm">
          {unphased.length === 1
            ? "1 task was left without a phase."
            : `${unphased.length} tasks were left without a phase.`}{" "}
          <span className="text-muted-foreground">
            Assign one so they show up grouped.
          </span>
        </p>
      )}

      {(sections.length > 0 || canManage) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs">
            {sections.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={expandAll}
                  className="rounded-md border border-border px-2.5 py-1 font-medium hover:bg-muted"
                >
                  Expand all
                </button>
                <button
                  type="button"
                  onClick={collapseAll}
                  className="rounded-md border border-border px-2.5 py-1 font-medium hover:bg-muted"
                >
                  Collapse all
                </button>
              </>
            )}
          </div>
          {canManage && <CreatePhaseButton projectId={projectId} />}
        </div>
      )}

      {/*
        Cada fase es un bloque con fondo propio: sin eso, el nombre de la fase y
        sus tareas se leen al mismo nivel y no se ve dónde termina una y empieza
        la siguiente.
      */}
      {phases.map((phase, i) => (
        <div
          key={phase.id}
          className="overflow-hidden rounded-lg border border-border bg-muted/30"
        >
          <PhaseHeader
            siblingProjects={siblingProjects}
            id={phase.id}
            projectId={projectId}
            name={phase.name}
            description={phase.description}
            taskCount={phase.nodes.length}
            estimatedHours={phase.estimatedHours}
            estimatedCount={phase.estimatedCount}
            totalTaskCount={phase.totalTaskCount}
            isFirst={i === 0}
            isLast={i === phases.length - 1}
            canManage={canManage}
            onAddTask={() => setAddingIn(phase.id)}
            expanded={!collapsed.has(phase.id)}
            onToggle={() => toggle(phase.id)}
          />
          {!collapsed.has(phase.id) && (
            <div className="bg-card px-3 py-1">
              <TaskTree
                projectId={projectId}
                projectName={projectName}
                nodes={phase.nodes}
                users={users}
                phases={phaseOptions}
                sprints={sprints}
                defaultPhaseId={phase.id}
                canManage={canManage}
                canContribute={canContribute}
                currentUserId={currentUserId}
            openTaskId={openTaskId}
                openAdd={addingIn === phase.id}
                onAddHandled={() => setAddingIn(null)}
              />
            </div>
          )}
        </div>
      ))}

      {empty && (
        <EmptyState
          icon={ListTodo}
          title="No tasks or phases"
          description={
            canManage
              ? "Start by creating a phase (e.g. “Kickoff and scope”): tasks always live inside one."
              : "No tasks in this project yet."
          }
          className="border-0 bg-transparent py-6"
        />
      )}

      {/*
        La sección "No phase" sólo existe si efectivamente hay algo suelto: un
        recuadro vacío con su encabezado aparecía en todo proyecto con fases.
      */}
      {unphased.length > 0 && (
        <div
          className={
            hasPhases
              ? "overflow-hidden rounded-lg border border-border bg-muted/30"
              : undefined
          }
        >
          {hasPhases && (
            <div className="flex items-start gap-2 px-2 py-2">
              <button
                type="button"
                onClick={() => toggle(UNPHASED)}
                className="mt-0.5 shrink-0 text-muted-foreground hover:text-foreground"
                aria-expanded={!collapsed.has(UNPHASED)}
                aria-label={
                  collapsed.has(UNPHASED) ? "Expand without phase" : "Collapse without phase"
                }
              >
                {collapsed.has(UNPHASED) ? (
                  <ChevronRight className="size-4" />
                ) : (
                  <ChevronDown className="size-4" />
                )}
              </button>
              <h3 className="flex flex-1 items-center gap-2 text-sm font-semibold uppercase tracking-wide text-foreground">
                No phase
                <span className="rounded-full tone-warning px-2 text-xs font-medium normal-case">
                  {unphased.length} a reubicar
                </span>
              </h3>
            </div>
          )}
          {!collapsed.has(UNPHASED) && (
            <div className={hasPhases ? "bg-card px-3 py-1" : undefined}>
              <TaskTree
                projectId={projectId}
                projectName={projectName}
                nodes={unphased}
                users={users}
                phases={phaseOptions}
                sprints={sprints}
                defaultPhaseId=""
                canManage={canManage}
                canContribute={canContribute}
                currentUserId={currentUserId}
            openTaskId={openTaskId}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
