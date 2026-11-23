"use client";

import { useActionState, useEffect } from "react";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CriteriaInput } from "./criteria-input";
import { formatDate } from "@/lib/dates";
import { Select } from "@/components/ui/select";
import { Field } from "@/components/shared/field";
import {
  ATTENTION_SIZE_GLOSS,
  ATTENTION_SIZE_LABELS,
  PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  WORK_KIND_LABELS,
  toOptions,
} from "@/config/enums";
import { initialActionState } from "@/lib/action-state";
import {
  createTaskAction,
  updateTaskAction,
} from "@/modules/tasks/actions";
import type { TaskFormValues } from "@/modules/tasks/form-values";
import type { Option } from "@/modules/projects/form-values";
import { useActionToast } from "@/components/ui/toast";

const STATUS_OPTIONS = toOptions(TASK_STATUS_LABELS);
const PRIORITY_OPTIONS = toOptions(PRIORITY_LABELS);

export function TaskFormDialog({
  mode,
  taskId,
  defaultValues,
  users,
  phases = [],
  sprints = [],
  open,
  onOpenChange,
  titleText,
}: {
  mode: "create" | "edit";
  taskId?: string;
  defaultValues: TaskFormValues;
  users: Option[];
  phases?: Option[];
  sprints?: Option[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  titleText?: string;
}) {
  const action =
    mode === "create"
      ? createTaskAction
      : updateTaskAction.bind(null, taskId ?? "");

  const [state, formAction, pending] = useActionState(
    action,
    initialActionState
  );
  useActionToast(state);

  useEffect(() => {
    if (state.ok) onOpenChange(false);
  }, [state.ok, onOpenChange]);

  const errors = state.errors ?? {};

  /*
    El sprint se deduce de la fecha fin. El select arranca en "automático" y el
    cartel dice a dónde cayó, para que quede claro que el campo vacío no
    significa "sin sprint" sino "que lo decidan las fechas".
  */
  const derivedSprintName = sprints.find(
    (o) => o.value === defaultValues.derivedSprintId
  )?.label;
  const sprintHint = defaultValues.sprintId
    ? "Pinned by hand: dates no longer move it."
    : derivedSprintName
      ? `Automatic by due date: ${derivedSprintName}.`
      : "Automatic: the due date falls in no sprint, so it stays in the backlog.";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {titleText ??
              (mode === "create" ? "New task" : "Edit task")}
          </DialogTitle>
        </DialogHeader>

        <form action={formAction} className="flex min-h-0 flex-col">
          <input type="hidden" name="projectId" value={defaultValues.projectId} />
          <input type="hidden" name="parentId" value={defaultValues.parentId} />

          <DialogBody className="space-y-4">
            {state.message && !state.ok && (
              <p className="rounded-md border tone-danger px-3 py-2 text-sm">
                {state.message}
              </p>
            )}

            <Field label="Title" htmlFor="title" required error={errors.title}>
              <Input
                id="title"
                name="title"
                defaultValue={defaultValues.title}
                autoFocus
              />
            </Field>

            {/*
              La fase es obligatoria para las tareas de primer nivel: sin eso el
              trabajo cae en un cajón "No phase" que no aparece agrupado en
              ningún lado. Las subtareas no la eligen — heredan la del padre.
            */}
            {!defaultValues.parentId && (
              <Field
                label="Phase"
                htmlFor="phaseId"
                required
                error={errors.phaseId}
                hint={
                  phases.length === 0
                    ? "This project has no phases yet. Create one before adding tasks."
                    : undefined
                }
              >
                <Select
                  id="phaseId"
                  name="phaseId"
                  defaultValue={defaultValues.phaseId}
                  disabled={phases.length === 0}
                >
                  <option value="">
                    {phases.length === 0 ? "No phases available" : "Pick a phase"}
                  </option>
                  {phases.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              </Field>
            )}
            {defaultValues.parentId && (
              <input type="hidden" name="phaseId" value={defaultValues.phaseId} />
            )}

            {/*
              Sólo si el squad tiene sprints cargados: sin sprints el select no
              ofrecería nada y el valor queda igual en automático.
            */}
            {sprints.length > 0 && (
              <Field
                label="Sprint"
                htmlFor="sprintId"
                error={errors.sprintId}
                hint={sprintHint}
              >
                <Select
                  id="sprintId"
                  name="sprintId"
                  defaultValue={defaultValues.sprintId}
                >
                  <option value="">Automatic (by due date)</option>
                  {sprints.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              </Field>
            )}

            <Field label="Description" htmlFor="description" error={errors.description}>
              <Textarea id="description" name="description" defaultValue={defaultValues.description} />
            </Field>

            <div className="grid grid-cols-2 gap-4">
              {/*
                Al crear, el estado es siempre "no iniciado": una tarea que nace
                en progreso o completada deja sin sellar sus fechas reales, que
                el dominio escribe recién en el cambio de estado.
              */}
              {mode === "create" ? (
                <Field label="Status" hint="Every new task starts as not started.">
                  <input type="hidden" name="status" value="NOT_STARTED" />
                  <Input value={TASK_STATUS_LABELS.NOT_STARTED} disabled readOnly />
                </Field>
              ) : (
                <Field label="Status" htmlFor="status" required error={errors.status}>
                  <Select id="status" name="status" defaultValue={defaultValues.status}>
                    {STATUS_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </Select>
                </Field>
              )}
              <Field label="Priority" htmlFor="priority" required error={errors.priority}>
                <Select id="priority" name="priority" defaultValue={defaultValues.priority}>
                  {PRIORITY_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              </Field>
            </div>

            {/*
              Planificado vs. real. Las dos de la derecha las sella el dominio
              al cambiar de estado y no se editan: si se pudieran escribir a
              mano, "cuánto tardó de verdad" dejaría de ser un dato medido.
            */}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Field
                label="Planned start"
                htmlFor="startDate"
                error={errors.startDate}
              >
                <Input id="startDate" name="startDate" type="date" defaultValue={defaultValues.startDate} />
              </Field>
              <Field label="Actual start" hint="Sealed when it moves to in progress.">
                <Input
                  value={formatDate(defaultValues.actualStart || null)}
                  disabled
                  readOnly
                />
              </Field>
              <Field
                label="Planned end"
                htmlFor="dueDate"
                error={errors.dueDate}
              >
                <Input id="dueDate" name="dueDate" type="date" defaultValue={defaultValues.dueDate} />
              </Field>
              <Field label="Actual end" hint="Sealed on completion.">
                <Input
                  value={formatDate(defaultValues.actualEnd || null)}
                  disabled
                  readOnly
                />
              </Field>
            </div>

            <Field
              label="Owner"
              htmlFor="ownerId"
              error={errors.ownerId}
              hint="Required for critical tasks."
            >
              <Select id="ownerId" name="ownerId" defaultValue={defaultValues.ownerId}>
                <option value="">Unassigned</option>
                {users.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </Select>
            </Field>

            <div className="grid grid-cols-2 gap-4">
              <Field label="Estimated hours" htmlFor="estimatedHours" error={errors.estimatedHours}>
                <Input id="estimatedHours" name="estimatedHours" type="number" step="0.5" min="0" defaultValue={defaultValues.estimatedHours} />
              </Field>
              <Field
                label="Hours used"
                hint="Working days between in progress and completed."
              >
                <Input value={defaultValues.spentHours || "—"} disabled readOnly />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Field
                label="Size"
                htmlFor="size"
                error={errors.size}
                hint="Human attention it needs, not execution hours."
              >
                <Select id="size" name="size" defaultValue={defaultValues.size}>
                  <option value="">No size</option>
                  {toOptions(ATTENTION_SIZE_LABELS).map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label} · {ATTENTION_SIZE_GLOSS[o.value]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Work type" htmlFor="workKind" error={errors.workKind}>
                <Select id="workKind" name="workKind" defaultValue={defaultValues.workKind}>
                  <option value="">Not set</option>
                  {toOptions(WORK_KIND_LABELS).map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              </Field>
            </div>

            <Field
              label="Acceptance criteria"
              error={errors.acceptanceCriteria}
              hint="One per line: they get ticked off one by one in the detail."
            >
              <CriteriaInput
                name="acceptanceCriteria"
                defaultValue={defaultValues.acceptanceCriteria}
              />
            </Field>

            <div className="flex items-end gap-4">
              <Field label="Progress (%)" htmlFor="progress" error={errors.progress} className="w-32">
                <Input id="progress" name="progress" type="number" min="0" max="100" defaultValue={defaultValues.progress} />
              </Field>
              <label className="mb-2 flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="progressManual"
                  defaultChecked={defaultValues.progressManual}
                  className="size-4 accent-[var(--primary)]"
                />
                Manual progress (do not compute from subtasks)
              </label>
            </div>
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : mode === "create" ? "Create" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
