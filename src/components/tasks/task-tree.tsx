"use client";

import { useActionState, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  CircleCheck,
  MoreVertical,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EnumBadge } from "@/components/shared/enum-badge";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { TaskFormDialog } from "./task-form-dialog";
import { TaskPanelHost } from "./task-panel-host";
import {
  TASK_STATUS_LABELS,
  TASK_STATUS_TONE,
  type PriorityName,
  type TaskStatusName,
} from "@/config/enums";
import { MAX_SUBTASKS, MAX_TASK_DEPTH } from "@/config/tasks";
import { initialActionState } from "@/lib/action-state";
import {
  deleteTaskAction,
  setTaskStatusAction,
} from "@/modules/tasks/actions";
import { emptyTaskFormValues } from "@/modules/tasks/form-values";
import type { Option } from "@/modules/projects/form-values";
import { getDueStatus } from "@/lib/business";
import { formatDate } from "@/lib/dates";
import { formatHours } from "@/lib/utils";

import { PriorityMark } from "@/components/shared/priority-mark";
import { useActionToast } from "@/components/ui/toast";

export interface TaskTreeNode {
  id: string;
  /** `PLAT-12`. Es como se nombra la tarea fuera de la pantalla. */
  code: string | null;
  title: string;
  status: TaskStatusName;
  priority: PriorityName;
  progress: number;
  estimatedHours: number | null;
  startDate: string | null;
  dueDate: string | null;
  /** Sólo para el tooltip de la columna de fin. */
  actualEnd: string | null;
  completed: boolean;
  ownerName: string | null;
  assigneeIds: string[];
  collaboratorNames: string[];
  blockerReason: string | null;
  allSubtasksDone: boolean;
  subtasks: TaskTreeNode[];
}

interface TreeContext {
  projectId: string;
  projectName: string;
  /** Tarea a abrir al montar, si vino por enlace profundo. */
  openTaskId?: string;
  users: Option[];
  phases: Option[];
  sprints: Option[];
  canManage: boolean;
  canContribute: boolean;
  currentUserId: string;
}

const DUE_TONE = {
  overdue: "text-[var(--sem-red)]",
  due_soon: "text-[var(--sem-yellow)]",
  on_track: "text-muted-foreground",
} as const;


function CompleteParentButton({ taskId }: { taskId: string }) {
  const [guardado, formAction, pending] = useActionState(
    setTaskStatusAction.bind(null, taskId),
    initialActionState
  );
  useActionToast(guardado);
  return (
    <form action={formAction}>
      <input type="hidden" name="status" value="COMPLETED" />
      <Button type="submit" size="sm" variant="secondary" disabled={pending}>
        <CircleCheck />
        Completar tarea
      </Button>
    </form>
  );
}

function TaskRow({
  node,
  depth,
  ctx,
}: {
  node: TaskTreeNode;
  depth: number;
  ctx: TreeContext;
}) {
  const [expanded, setExpanded] = useState(true);
  // Abierta de entrada si el enlace apuntaba a esta tarea.
  const [detailOpen, setDetailOpen] = useState(ctx.openTaskId === node.id);
  const canAddSubtask =
    depth < MAX_TASK_DEPTH && node.subtasks.length < MAX_SUBTASKS;
  const [addOpen, setAddOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const hasChildren = node.subtasks.length > 0;
  const isMine = node.assigneeIds.includes(ctx.currentUserId);
  const canEdit = ctx.canManage || (ctx.canContribute && isMine);
  const canManage = ctx.canManage;
  const due = getDueStatus(node.dueDate, node.completed);

  return (
    <div>
      <div
        className="flex items-center gap-2 rounded-md py-2 pr-1 hover:bg-muted/50"
        style={{ paddingLeft: depth * 20 }}
      >
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className={`shrink-0 text-muted-foreground ${hasChildren ? "" : "invisible"}`}
          aria-label={expanded ? "Colapsar" : "Expandir"}
        >
          {expanded ? (
            <ChevronDown className="size-4" />
          ) : (
            <ChevronRight className="size-4" />
          )}
        </button>

        <div className="min-w-0 flex-1">
          {/* El título abre el detalle; expandir queda en el chevrón. */}
          <button
            type="button"
            onClick={() => setDetailOpen(true)}
            className={`block max-w-full truncate text-left text-sm hover:underline ${
              node.completed ? "text-muted-foreground line-through" : "font-medium"
            }`}
          >
            {node.code && (
              <span className="mr-1 font-mono text-xs font-normal text-muted-foreground">
                {node.code}
              </span>
            )}
            {node.title}
          </button>
          {hasChildren && (
            <p className="text-xs text-muted-foreground">
              {node.subtasks.length} subtareas
            </p>
          )}
        </div>

        {/*
          Todo lo comparable va en columnas de ancho fijo: apilado bajo el
          título no se podía leer de una fila a la otra, que es para lo que
          sirve un listado.
        */}
        <span
          className="hidden w-32 shrink-0 truncate text-xs text-muted-foreground lg:block"
          title={node.ownerName ?? "Unassigned"}
        >
          {node.ownerName ?? "—"}
        </span>
        <span className="hidden w-16 shrink-0 text-right text-xs tabular-nums text-muted-foreground sm:block">
          {node.estimatedHours != null ? formatHours(node.estimatedHours) : "—"}
        </span>
        <span className="hidden w-24 shrink-0 text-right text-xs tabular-nums text-muted-foreground sm:block">
          {node.startDate ? formatDate(node.startDate) : "—"}
        </span>
        <span
          className={`hidden w-24 shrink-0 text-right text-xs tabular-nums sm:block ${
            due ? DUE_TONE[due] : "text-muted-foreground"
          }`}
          title={
            node.actualEnd
              ? `Fin real: ${formatDate(node.actualEnd)}`
              : "No actual end yet"
          }
        >
          {node.dueDate ? formatDate(node.dueDate) : "—"}
        </span>

        <div className="w-16 shrink-0">
          <PriorityMark value={node.priority} compact />
        </div>
        <div className="hidden w-20 shrink-0 md:block">
          <Progress value={node.progress} />
        </div>

        {/*
          El estado no se cambia desde acá: se mueve en el Kanban, que es donde
          el cambio tiene contexto (y donde bloquear una tarea pide el motivo).
        */}
        <div className="w-28 shrink-0">
          <EnumBadge
            value={node.status}
            labels={TASK_STATUS_LABELS}
            tones={TASK_STATUS_TONE}
          />
        </div>

        {(canManage || canEdit) && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Task actions">
                <MoreVertical />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              {/*
                Se oculta en vez de dejar que la acción falle: el árbol llega
                hasta MAX_DEPTH niveles y cada tarea admite MAX_SUBTASKS hijas.
              */}
              {canManage && canAddSubtask && (
                <DropdownMenuItem onSelect={() => setAddOpen(true)}>
                  <Plus />
                  Add subtask
                </DropdownMenuItem>
              )}
              {canEdit && (
                <DropdownMenuItem onSelect={() => setDetailOpen(true)}>
                  <Pencil />
                  Edit
                </DropdownMenuItem>
              )}
              {canManage && (
                <DropdownMenuItem
                  onSelect={() => setDeleteOpen(true)}
                  className="text-[var(--sem-red)]"
                >
                  <Trash2 />
                  Delete
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {/* Sugerencia: completar tarea cuando todas las subtareas están listas */}
      {hasChildren &&
        node.allSubtasksDone &&
        !node.completed &&
        canEdit && (
          <div
            className="mb-1 ml-6 flex items-center justify-between gap-2 rounded-md border tone-success px-3 py-1.5 text-xs"
            style={{ marginLeft: depth * 20 + 24 }}
          >
            <span>All subtasks are complete.</span>
            <CompleteParentButton taskId={node.id} />
          </div>
        )}

      {expanded &&
        node.subtasks.map((child) => (
          <TaskRow key={child.id} node={child} depth={depth + 1} ctx={ctx} />
        ))}

      {detailOpen && (
        <TaskPanelHost taskId={node.id} onClose={() => setDetailOpen(false)} />
      )}
      {addOpen && (
        <TaskFormDialog
          mode="create"
          defaultValues={emptyTaskFormValues(ctx.projectId, node.id)}
          users={ctx.users}
          phases={ctx.phases}
          sprints={ctx.sprints}
          open={addOpen}
          onOpenChange={setAddOpen}
          titleText="New subtask"
        />
      )}
      {deleteOpen && (
        <ConfirmDialog
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          title="Delete task"
          description={`Delete “${node.title}”? Its subtasks go too (soft delete).`}
          confirmLabel="Delete"
          action={deleteTaskAction.bind(null, node.id)}
        />
      )}
    </div>
  );
}

export function TaskTree({
  projectId,
  projectName,
  nodes,
  users,
  phases = [],
  sprints = [],
  defaultPhaseId = "",
  canManage,
  canContribute,
  currentUserId,
  openAdd,
  onAddHandled,
  openTaskId,
}: {
  projectId: string;
  projectName: string;
  nodes: TaskTreeNode[];
  users: Option[];
  phases?: Option[];
  sprints?: Option[];
  defaultPhaseId?: string;
  canManage: boolean;
  canContribute: boolean;
  currentUserId: string;
  /** Se pone en true desde el encabezado de la fase para abrir el alta. */
  openAdd?: boolean;
  onAddHandled?: () => void;
  openTaskId?: string;
}) {
  const [addOpen, setAddOpen] = useState(openAdd ?? false);
  // El encabezado de la fase pide el alta desde afuera.
  const [seenOpenAdd, setSeenOpenAdd] = useState(openAdd);
  if (openAdd !== seenOpenAdd) {
    setSeenOpenAdd(openAdd);
    if (openAdd) setAddOpen(true);
  }

  const ctx: TreeContext = {
    projectId,
    projectName,
    openTaskId,
    users,
    phases,
    sprints,
    canManage,
    canContribute,
    currentUserId,
  };

  return (
    <div>
      {/*
        El alta de tarea ya no tiene botón propio acá: la dispara el encabezado
        de la fase, para no repetir un botón flotante por cada fase del
        proyecto. Cuando la fase no tiene ninguna tarea, el vacío ofrece la
        acción.
      */}
      {nodes.length === 0 ? (
        <div className="py-6 text-center">
          <p className="text-sm text-muted-foreground">No tasks yet.</p>
          {canManage && (
            <Button
              size="sm"
              variant="secondary"
              className="mt-2"
              onClick={() => setAddOpen(true)}
            >
              <Plus />
              New task
            </Button>
          )}
        </div>
      ) : (
        <>
          {/*
            Con cinco columnas los números dejan de explicarse solos. El
            encabezado usa exactamente los mismos anchos que la fila, así que si
            uno cambia hay que cambiar el otro.
          */}
          <div className="flex items-center gap-2 border-b border-border py-1.5 pr-1 text-2xs font-medium uppercase tracking-wide text-muted-foreground">
            <span className="size-4 shrink-0" aria-hidden />
            <span className="min-w-0 flex-1">Task</span>
            <span className="hidden w-32 shrink-0 lg:block">Owner</span>
            <span className="hidden w-16 shrink-0 text-right sm:block">Est.</span>
            <span className="hidden w-24 shrink-0 text-right sm:block">Start</span>
            <span className="hidden w-24 shrink-0 text-right sm:block">Fin</span>
            <span className="w-16 shrink-0">Prior.</span>
            <span className="hidden w-20 shrink-0 md:block">Progress</span>
            <span className="w-28 shrink-0">Status</span>
            <span className="w-8 shrink-0" aria-hidden />
          </div>
          <div className="divide-y divide-border">
            {nodes.map((node) => (
              <TaskRow key={node.id} node={node} depth={0} ctx={ctx} />
            ))}
          </div>
        </>
      )}

      {addOpen && (
        <TaskFormDialog
          mode="create"
          defaultValues={emptyTaskFormValues(projectId, "", defaultPhaseId)}
          users={users}
          phases={phases}
          sprints={sprints}
          open={addOpen}
          onOpenChange={(next) => {
            setAddOpen(next);
            if (!next) onAddHandled?.();
          }}
        />
      )}
    </div>
  );
}
