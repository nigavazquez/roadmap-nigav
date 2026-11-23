import { toDateInputValue } from "@/lib/dates";
import type { TaskWithAssignees } from "./queries";

export interface TaskFormValues {
  projectId: string;
  phaseId: string;
  parentId: string;
  /** Sprint fijado a mano. Vacío = automático, lo decide la fecha fin. */
  sprintId: string;
  /** Sprint vigente cuando lo puso la derivación: sólo para mostrarlo. */
  derivedSprintId: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  ownerId: string;
  collaboratorIds: string[];
  startDate: string;
  dueDate: string;
  /** Solo lectura: las sella el dominio al cambiar de estado. */
  actualStart: string;
  actualEnd: string;
  estimatedHours: string;
  /** Atención humana que pide: S, M o L. Vacío = sin tamaño. */
  size: string;
  /** Tipo de trabajo. Vacío = sin clasificar. */
  workKind: string;
  spentHours: string;
  weeklyHours: string;
  acceptanceCriteria: string;
  progress: string;
  progressManual: boolean;
}

export function emptyTaskFormValues(
  projectId: string,
  parentId = "",
  phaseId = ""
): TaskFormValues {
  return {
    projectId,
    phaseId,
    parentId,
    sprintId: "",
    derivedSprintId: "",
    title: "",
    description: "",
    status: "NOT_STARTED",
    priority: "MEDIUM",
    ownerId: "",
    collaboratorIds: [],
    startDate: "",
    actualStart: "",
    actualEnd: "",
    dueDate: "",
    estimatedHours: "",
    size: "",
    workKind: "",
    spentHours: "",
    weeklyHours: "",
    acceptanceCriteria: "",
    progress: "0",
    progressManual: false,
  };
}

export function toTaskFormValues(task: TaskWithAssignees): TaskFormValues {
  const owner = task.assignees.find((a) => a.isOwner);
  const collaborators = task.assignees
    .filter((a) => !a.isOwner)
    .map((a) => a.userId);
  return {
    projectId: task.projectId,
    phaseId: task.phaseId ?? "",
    parentId: task.parentId ?? "",
    // Si el sprint lo puso la derivación, el select queda en "automático" y el
    // valor derivado se muestra al lado. Preseleccionarlo lo fijaría a mano en
    // el primer guardado, sin que nadie lo haya decidido.
    sprintId: task.sprintPinned ? (task.sprintId ?? "") : "",
    derivedSprintId: task.sprintPinned ? "" : (task.sprintId ?? ""),
    title: task.title,
    description: task.description ?? "",
    status: task.status,
    priority: task.priority,
    ownerId: owner?.userId ?? "",
    collaboratorIds: collaborators,
    startDate: toDateInputValue(task.startDate),
    actualStart: toDateInputValue(task.actualStart),
    actualEnd: toDateInputValue(task.actualEnd),
    dueDate: toDateInputValue(task.dueDate),
    estimatedHours: task.estimatedHours != null ? task.estimatedHours.toString() : "",
    size: task.size ?? "",
    workKind: task.workKind ?? "",
    spentHours: task.spentHours != null ? task.spentHours.toString() : "",
    weeklyHours: task.weeklyHours != null ? task.weeklyHours.toString() : "",
    acceptanceCriteria: task.acceptanceCriteria ?? "",
    progress: String(task.progress),
    progressManual: task.progressManual,
  };
}
