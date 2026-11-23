import "server-only";
import type { AttentionSize, Priority, ProjectStatus, TaskStatus, WorkKind } from "@prisma/client";
import { prisma } from "@/lib/prisma";
// Se re-exporta para no romper los imports que ya apuntan acá.
export { progressFromChildren } from "@/lib/business";
import { progressFromChildren } from "@/lib/business";
import {
  sprintForDate,
  sumRoots,
  sumSubtree,
  workingHoursBetween,
  type HourNode,
} from "@/lib/business";
import { parseChecklist, toggleChecklistItem } from "@/lib/markdown";
import { MAX_SUBTASKS, MAX_TASK_DEPTH as MAX_DEPTH } from "@/config/tasks";
import { allocateTaskCode } from "@/lib/task-code";
import { logActivity, logChanges } from "@/lib/audit";
import { AppError, NotFoundError, ValidationError } from "@/lib/errors";
import { fromDateInput } from "@/lib/dates";
import { clampPercent } from "@/lib/utils";
import { notifyMany } from "@/modules/notifications/service";
import type { TaskFormInput } from "./schema";

const AUDIT_FIELDS = [
  "title",
  "status",
  "priority",
  "startDate",
  "dueDate",
  "progress",
  "size",
  "workKind",
] as const;

export { MAX_SUBTASKS, MAX_TASK_DEPTH as MAX_DEPTH } from "@/config/tasks";

/** Nivel de una tarea contando desde su raíz. */
async function depthOf(taskId: string): Promise<number> {
  let depth = 0;
  let current: string | null = taskId;
  const seen = new Set<string>();
  while (current && !seen.has(current)) {
    seen.add(current);
    const row: { parentId: string | null } | null = await prisma.task.findFirst({
      where: { id: current },
      select: { parentId: true },
    });
    if (!row?.parentId) break;
    depth += 1;
    current = row.parentId;
  }
  return depth;
}

/** Cuántos niveles cuelgan de una tarea (0 = no tiene hijas). */
async function subtreeDepthOf(taskId: string): Promise<number> {
  let depth = 0;
  let frontier = [taskId];
  while (frontier.length > 0) {
    const children = await prisma.task.findMany({
      where: { parentId: { in: frontier } },
      select: { id: true },
    });
    if (children.length === 0) break;
    depth += 1;
    frontier = children.map((c) => c.id);
  }
  return depth;
}

/**
 * Valida que una tarea pueda colgar de `parentId`.
 *
 * Dos reglas del dominio:
 *   · el árbol llega hasta MAX_DEPTH — el último nivel es hoja y no admite
 *     hijas;
 *   · una tarea admite como máximo MAX_SUBTASKS hijas.
 *
 * Sin el tope, el avance por subtareas cerradas se vuelve ilegible: cada
 * subtarea vale 1/N y con N grande dejan de moverse los números.
 *
 * `childId` es la tarea que se está moviendo, si es un cambio de padre: se
 * excluye del conteo de hermanas y se tiene en cuenta la profundidad del
 * subárbol que se lleva consigo.
 */
async function assertCanBeChildOf(parentId: string, childId?: string) {
  const parent = await prisma.task.findFirst({
    where: { id: parentId },
    select: { id: true, parentId: true, phaseId: true },
  });
  if (!parent) throw new NotFoundError("The parent task does not exist.");

  const parentDepth = await depthOf(parentId);
  // Lo que se cuelgue arrastra su propio subárbol.
  const carried = childId ? await subtreeDepthOf(childId) : 0;
  if (parentDepth + 1 + carried > MAX_DEPTH) {
    const niveles =
      MAX_DEPTH === 1 ? "un solo nivel" : `${MAX_DEPTH} niveles`;
    throw new AppError(
      "CONFLICT",
      carried > 0
        ? `This task has subtasks and the tree allows ${niveles}: it cannot become a subtask of another.`
        : "A subtask cannot have subtasks: it is the last level.",
      409
    );
  }

  const siblings = await prisma.task.count({
    where: { parentId, ...(childId ? { id: { not: childId } } : {}) },
  });
  if (siblings >= MAX_SUBTASKS) {
    throw new AppError(
      "CONFLICT",
      `A task allows at most ${MAX_SUBTASKS} subtasks.`,
      409
    );
  }
  return parent;
}


function avg(nums: number[]): number {
  if (nums.length === 0) return 0;
  return clampPercent(nums.reduce((a, b) => a + b, 0) / nums.length);
}

function toData(input: TaskFormInput) {
  return {
    projectId: input.projectId,
    phaseId: input.phaseId ?? null,
    parentId: input.parentId ?? null,
    title: input.title,
    description: input.description ?? null,
    status: input.status as TaskStatus,
    priority: input.priority as Priority,
    startDate: fromDateInput(input.startDate),
    dueDate: fromDateInput(input.dueDate),
    estimatedHours: input.estimatedHours ?? null,
    // Sólo si vinieron: ausente es "no lo toques" (ver `clearableEnum`).
    ...(input.size !== undefined ? { size: input.size as AttentionSize | null } : {}),
    ...(input.workKind !== undefined ? { workKind: input.workKind as WorkKind | null } : {}),
    acceptanceCriteria: input.acceptanceCriteria ?? null,
    // `spentHours`, `progress` y las fechas reales no vienen del formulario:
    // los deriva el dominio al cambiar de estado.
  };
}

/**
 * Sprint que le corresponde a una tarea.
 *
 * Un solo campo (`sprintId`) con una marca de intención (`sprintPinned`), en
 * vez de un par manual/derivado: así capacidad, backlog y tablero siguen
 * leyendo `sprintId` sin cambios, y no hay dos valores que puedan discrepar.
 *
 * Elegir un sprint a mano lo fija —las fechas dejan de moverlo—; elegir
 * "automático" lo devuelve a depender de la fecha fin.
 */
async function resolveSprint(
  projectId: string,
  dueDate: Date | null,
  chosen: string | undefined
): Promise<{ sprintId: string | null; sprintPinned: boolean }> {
  /*
    Los sprints son del área y los comparten todos los squads, así que no hay
    scope que aplicar: una tarea cae en el sprint cuyo rango contiene su fecha
    fin, sin importar de qué proyecto sea. Antes esto se filtraba por squad
    porque cada uno tenía su propio calendario con las mismas fechas.
  */
  const sprints = await prisma.sprint.findMany({
    select: { id: true, startDate: true, endDate: true },
    orderBy: { startDate: "asc" },
  });

  if (chosen) {
    if (!sprints.some((s) => s.id === chosen)) {
      throw new ValidationError("That sprint does not exist.");
    }
    return { sprintId: chosen, sprintPinned: true };
  }
  return { sprintId: sprintForDate(dueDate, sprints), sprintPinned: false };
}

/** Reemplaza los asignados (responsable + colaboradores) de una tarea. */
async function setAssignees(
  taskId: string,
  ownerId: string | null,
  collaborators: string[]
) {
  await prisma.taskAssignee.deleteMany({ where: { taskId } });
  const rows: { taskId: string; userId: string; isOwner: boolean }[] = [];
  if (ownerId) rows.push({ taskId, userId: ownerId, isOwner: true });
  for (const c of collaborators) {
    if (c && c !== ownerId) rows.push({ taskId, userId: c, isOwner: false });
  }
  if (rows.length > 0) {
    await prisma.taskAssignee.createMany({ data: rows, skipDuplicates: true });
  }
}

/**
 * Recalcula el avance del proyecto (promedio de sus tareas de primer nivel) y
 * su rango real de fechas, y propaga el avance al roadmap.
 *
 * `derivedProgress` se escribe siempre; `progress` sólo si no hay override
 * manual. Así el valor calculado nunca destruye al declarado, y se pueden
 * contrastar.
 */
/**
 * Recalcula todo lo derivado de un proyecto: su avance, sus horas por tarea,
 * fase y proyecto, y el avance del roadmap que lo contiene.
 *
 * Se expone para que mover una fase de un proyecto a otro pueda dejar a los dos
 * consistentes. Es la misma función que ya corría en cada alta y cada cambio de
 * estado, con nombre público.
 */
export async function recomputeProject(projectId: string) {
  await recomputeProjectProgress(projectId);
}

/**
 * El estado del proyecto sigue al de su trabajo.
 *
 * Un proyecto con las cuatro tareas cerradas se quedaba EN CURSO para siempre,
 * con la barra al 100 %: el tablero decía dos cosas distintas del mismo
 * proyecto y había que acordarse de ir a cambiarlo a mano.
 *
 * La condición es **por estado y no por el número**. El avance de una hoja es
 * `COMPLETADA ? 100 : 0`, pero `progressManual` permite declararlo a mano, así
 * que un 100 % no prueba que el trabajo esté hecho; que todas las tareas estén
 * COMPLETADAS, sí.
 *
 * Es simétrica, que es la mitad que suele faltar: si al proyecto cerrado le
 * entra una tarea nueva, o se reabre una, vuelve a EN CURSO. Sin esa vuelta, un
 * proyecto completado una vez mentiría para siempre en la otra dirección. Es la
 * misma regla que ya rige para una tarea —«reabrir borra el cierre»—, aplicada
 * un nivel más arriba.
 *
 * Lo que no toca:
 *
 *  · **Un proyecto sin tareas**, o con todas canceladas. `vivas` viene vacío y
 *    «todas cerradas» sería cierto por vacuidad: un contenedor vacío no es un
 *    proyecto entregado.
 *  · **CANCELADO**. Cancelar es una decisión sobre el proyecto, no un resumen
 *    de sus tareas, y ninguna tarea que se cierre debería revertirla.
 *  · **Los demás estados abiertos.** Sólo se sale de ellos hacia COMPLETADO; no
 *    se convierte PLANIFICADO en EN CURSO porque alguien arrancó una tarea.
 *    Eso es otra regla, y no es la que este cambio vino a resolver.
 *
 * Sobre la guarda de `updateProject`, que impide completar un proyecto con
 * tareas críticas abiertas: esto no la saltea, la cumple por construcción. Si
 * todas las tareas vivas están COMPLETADAS no queda ninguna crítica abierta, que
 * es exactamente lo que esa guarda cuenta. No se la vuelve a invocar porque
 * pediría el actor y el permiso de una acción que acá no hace nadie.
 */
function statusFromWork(
  actual: string,
  vivas: Array<{ status: string }>
): { status: ProjectStatus } | Record<string, never> {
  if (actual === "CANCELLED") return {};
  if (vivas.length === 0) return {};

  const todasCerradas = vivas.every((t) => t.status === "COMPLETED");
  if (todasCerradas && actual !== "COMPLETED") return { status: "COMPLETED" };
  if (!todasCerradas && actual === "COMPLETED") return { status: "IN_PROGRESS" };
  return {};
}

async function recomputeProjectProgress(projectId: string) {
  const project = await prisma.project.findFirst({
    where: { id: projectId },
    select: { id: true, progressManual: true, roadmapId: true, status: true },
  });
  if (!project) return;

  const tasks = await prisma.task.findMany({
    where: { projectId },
    select: {
      progress: true,
      parentId: true,
      status: true,
      startDate: true,
      dueDate: true,
    },
  });
  /*
    Lo cancelado no cuenta, ni para el avance ni para las fechas.
    
    Una tarea cancelada conserva el avance que tenía —es el registro de hasta
    dónde se llegó— y promediarlo congelaba el proyecto: uno con ocho tareas
    terminadas y dos canceladas a mitad de camino no podía pasar del 81 %,
    aunque no quedara nada por hacer. Y una cancelada con la fecha fin más
    lejana estiraba la línea de tiempo con trabajo que nadie va a hacer.

    Es la regla que `progressFromChildren` ya aplicaba para las subtareas. Que
    las dos funciones que derivan avance no coincidieran era el bug.
  */
  const vivas = tasks.filter((t) => t.status !== "CANCELLED");
  const tops = vivas.filter((t) => t.parentId === null);
  const derived = tops.length ? avg(tops.map((t) => t.progress)) : 0;
  const starts = vivas.map((t) => t.startDate).filter((d): d is Date => d !== null);
  const dues = vivas.map((t) => t.dueDate).filter((d): d is Date => d !== null);
  const nuevoEstado = statusFromWork(project.status, vivas);

  await prisma.project.update({
    where: { id: projectId },
    data: {
      derivedProgress: derived,
      derivedStart: starts.length ? new Date(Math.min(...starts.map(Number))) : null,
      derivedEnd: dues.length ? new Date(Math.max(...dues.map(Number))) : null,
      ...(project.progressManual ? {} : { progress: derived }),
      ...nuevoEstado,
    },
  });

  /*
    La transición queda auditada, como cualquier cambio de estado que hace una
    persona. Sin actor: no la decidió nadie, la derivó el dominio al recalcular,
    y firmarla con quien cerró la última tarea diría algo que no pasó.
  */
  if (nuevoEstado.status) {
    await logActivity({
      actorId: null,
      action: "STATUS_CHANGE",
      entityType: "Project",
      entityId: projectId,
      field: "status",
      oldValue: project.status,
      newValue: nuevoEstado.status,
    });
  }

  await recomputeRoadmapProgress(project.roadmapId);
  await recomputeHours(projectId);
}

/**
 * Recalcula las horas agregadas del proyecto: por tarea (con su subárbol), por
 * fase y por proyecto.
 *
 * Es lo que Azure DevOps no hace: allá cada task lleva sus horas sueltas y no
 * hay un total por fase contra el cual planificar.
 *
 * Se resuelve con UN solo query y el árbol armado en memoria; la regla de
 * agregación vive en `sumSubtree`/`sumRoots` (src/lib/business.ts) para poder
 * testearla sin base.
 */
async function recomputeHours(projectId: string) {
  const rows = await prisma.task.findMany({
    where: { projectId },
    select: {
      id: true,
      parentId: true,
      phaseId: true,
      estimatedHours: true,
      spentHours: true,
      derivedEstimatedHours: true,
      status: true,
    },
  });

  // Árbol en memoria. `HourNode` sólo necesita horas y subtareas.
  type Node = HourNode & { id: string; phaseId: string | null };
  const byId = new Map<string, Node>();
  for (const r of rows) {
    byId.set(r.id, {
      id: r.id,
      phaseId: r.phaseId,
      estimatedHours: r.estimatedHours == null ? null : Number(r.estimatedHours),
      spentHours: r.spentHours == null ? null : Number(r.spentHours),
      cancelled: r.status === "CANCELLED",
      subtasks: [],
    });
  }
  const roots: Node[] = [];
  for (const r of rows) {
    const node = byId.get(r.id)!;
    const parent = r.parentId ? byId.get(r.parentId) : undefined;
    if (parent) parent.subtasks!.push(node);
    else roots.push(node);
  }

  // Horas efectivas por tarea; sólo se escriben las que cambiaron.
  const previous = new Map(
    rows.map((r) => [
      r.id,
      r.derivedEstimatedHours == null ? null : Number(r.derivedEstimatedHours),
    ])
  );
  await Promise.all(
    [...byId.values()].map((node) => {
      const value = sumSubtree(node).estimated;
      if (previous.get(node.id) === value) return null;
      return prisma.task.update({
        where: { id: node.id },
        data: { derivedEstimatedHours: value },
      });
    }).filter(Boolean)
  );

  // Por fase: sólo las tareas raíz, que es exactamente lo que agrupa la
  // pantalla de detalle de proyecto. Sumar todas las tareas con ese phaseId
  // contaría padres e hijas.
  const phases = await prisma.phase.findMany({
    where: { projectId },
    select: { id: true },
  });
  await Promise.all(
    phases.map((ph) => {
      const totals = sumRoots(roots.filter((r) => r.phaseId === ph.id));
      return prisma.phase.update({
        where: { id: ph.id },
        data: {
          derivedEstimatedHours: totals.estimated,
          derivedSpentHours: totals.spent,
          taskCount: totals.taskCount,
          estimatedCount: totals.estimatedCount,
        },
      });
    })
  );

  const projectTotals = sumRoots(roots);
  await prisma.project.update({
    where: { id: projectId },
    data: {
      derivedEstimatedHours: projectTotals.estimated,
      derivedSpentHours: projectTotals.spent,
    },
  });
}

/** Avance del roadmap = promedio del avance de sus proyectos. */
async function recomputeRoadmapProgress(roadmapId: string) {
  // Mismo criterio un nivel más arriba: un proyecto cancelado no arrastra el
  // avance del roadmap.
  const projects = await prisma.project.findMany({
    where: { roadmapId, status: { not: "CANCELLED" } },
    select: { progress: true },
  });
  await prisma.roadmap.update({
    where: { id: roadmapId },
    data: {
      derivedProgress: projects.length ? avg(projects.map((p) => p.progress)) : 0,
    },
  });
}

/**
 * Recalcula el avance hacia arriba: desde `startId` (inclusive) subiendo por los
 * padres. Un nodo con subtareas promedia a sus hijos en `derivedProgress`, y
 * además en `progress` si no tiene override manual; un nodo completado queda en
 * 100%. Al final, recalcula el avance del proyecto y del roadmap.
 */
async function recomputeUpwards(startId: string | null, projectId: string) {
  let id = startId;
  while (id) {
    const t = await prisma.task.findFirst({
      where: { id },
      select: { id: true, parentId: true, progressManual: true, status: true },
    });
    if (!t) break;

    const children = await prisma.task.findMany({
      where: { parentId: id },
      select: { status: true },
    });
    // El derivado refleja siempre a los hijos, tenga o no override manual.
    const derived = progressFromChildren(children);

    if (derived !== null) {
      await prisma.task.update({
        where: { id },
        data: {
          derivedProgress: derived,
          ...(t.progressManual ? {} : { progress: derived }),
        },
      });
    } else if (!t.progressManual) {
      // Hoja: el avance es binario, lo da el estado.
      await prisma.task.update({
        where: { id },
        data: { progress: t.status === "COMPLETED" ? 100 : 0 },
      });
    }
    id = t.parentId;
  }
  await recomputeProjectProgress(projectId);
}

export async function createTask(
  input: TaskFormInput,
  collaborators: string[],
  actorId: string | null
) {
  const data = toData(input);
  if (data.parentId) {
    const parent = await assertCanBeChildOf(data.parentId);
    // La subtarea vive en la fase de su padre: pedirla de nuevo abre la puerta
    // a que padre e hija queden en fases distintas.
    data.phaseId = parent.phaseId;
  }
  // La primera vez que una tarea tiene plan, ese plan es el compromiso.
  const baseline = data.dueDate
    ? { baselineStart: data.startDate, baselineEnd: data.dueDate }
    : {};
  const sprint = await resolveSprint(data.projectId, data.dueDate, input.sprintId);
  // El código y el alta van en la misma transacción: si la tarea no se crea, el
  // número no se gasta. Ver `allocateTaskCode` por qué el contador vive en el
  // proyecto y no sale de un `max()` sobre las tareas.
  const task = await prisma.$transaction(async (tx) => {
    const code = await allocateTaskCode(tx, data.projectId);
    return tx.task.create({
      data: {
        ...data,
        ...baseline,
        ...sprint,
        code,
        // El avance no se carga: nace en 0 y sube al cerrar subtareas, salvo que
        // la tarea se cree ya completada.
        progress: data.status === "COMPLETED" ? 100 : 0,
        completedAt: data.status === "COMPLETED" ? new Date() : null,
      },
    });
  });
  await setAssignees(task.id, input.ownerId ?? null, collaborators);
  await recomputeUpwards(task.parentId, task.projectId);
  await notifyMany(
    [input.ownerId ?? null, ...collaborators],
    {
      type: "TASK_ASSIGNED",
      title: `You were assigned a task: ${task.title}`,
      entityType: "Project",
      entityId: task.projectId,
    },
    actorId
  );
  await logActivity({
    actorId,
    action: "CREATE",
    entityType: "Task",
    entityId: task.id,
    newValue: task.title,
  });
  return task;
}

export async function updateTask(
  id: string,
  input: TaskFormInput,
  collaborators: string[],
  actorId: string | null
) {
  const before = await prisma.task.findFirst({ where: { id } });
  if (!before) throw new NotFoundError("The task does not exist.");

  const nextParent = toData(input).parentId;
  if (nextParent && nextParent !== before.parentId) {
    await assertCanBeChildOf(nextParent, id);
  }
  // Se congela la línea base recién cuando aparece el primer plan; después
  // las fechas se mueven libremente y la deriva queda medible.
  const freezeBaseline =
    before.baselineEnd === null && toData(input).dueDate
      ? {
          baselineStart: toData(input).startDate,
          baselineEnd: toData(input).dueDate,
        }
      : {};

  const prevAssignees = await prisma.taskAssignee.findMany({
    where: { taskId: id },
    select: { userId: true },
  });
  const prevSet = new Set(prevAssignees.map((a) => a.userId));

  const data = toData(input);
  // Igual que al crear: la subtarea toma la fase de su padre.
  if (data.parentId) {
    const parent = await prisma.task.findFirst({
      where: { id: data.parentId },
      select: { phaseId: true },
    });
    data.phaseId = parent?.phaseId ?? null;
  }
  const completing = data.status === "COMPLETED";
  // Se recalcula en cada guardado: si la fecha fin se movió a otro sprint, la
  // tarea lo sigue, salvo que alguien la haya fijado a mano.
  const sprint = await resolveSprint(data.projectId, data.dueDate, input.sprintId);
  const after = await prisma.task.update({
    where: { id },
    data: {
      ...data,
      ...freezeBaseline,
      ...sprint,
      ...(completing ? { progress: 100 } : {}),
      completedAt: completing ? (before.completedAt ?? new Date()) : null,
    },
  });
  await setAssignees(id, input.ownerId ?? null, collaborators);
  await recomputeUpwards(id, after.projectId);

  // Notificar solo a los asignados nuevos.
  const added = [input.ownerId ?? null, ...collaborators].filter(
    (uid): uid is string => Boolean(uid) && !prevSet.has(uid as string)
  );
  await notifyMany(
    added,
    {
      type: "TASK_ASSIGNED",
      title: `You were assigned a task: ${after.title}`,
      entityType: "Project",
      entityId: after.projectId,
    },
    actorId
  );

  await logChanges({
    actorId,
    entityType: "Task",
    entityId: id,
    before,
    after,
    fields: [...AUDIT_FIELDS],
  });
  return after;
}

/**
 * Resuelve el momento con el que se sella un cambio de estado.
 *
 * Sin día declarado es el reloj, que es el caso normal: el trabajo pasa dentro
 * de la aplicación y se registra mientras pasa. Con día declarado es ese día,
 * porque el hecho puede haber ocurrido antes de que alguien lo cargue —una
 * tribu que venía de una planilla trae meses de etapas cerradas—.
 *
 * Las dos condiciones son del dominio y no de quien llama, así que valen igual
 * desde el servidor MCP, desde la aplicación o desde un script.
 */
function sealingMoment(
  occurredOn: string | null | undefined,
  now: Date,
  actualStart: Date | null,
  completing: boolean
): { moment: Date; declared: Date | null } {
  if (!occurredOn) return { moment: now, declared: null };

  const declared = fromDateInput(occurredOn);
  if (!declared) {
    throw new ValidationError("The day it happened is not a valid date.");
  }
  if (declared.getTime() > now.getTime()) {
    throw new ValidationError(
      "The day it happened cannot be in the future: it has not happened yet."
    );
  }
  // Sólo al cerrar: una tarea no termina antes de empezar. Al arrancar no hay
  // con qué comparar, y si ya tenía inicio real no se vuelve a sellar.
  if (completing && actualStart && declared.getTime() < actualStart.getTime()) {
    throw new ValidationError(
      "The day it happened is earlier than the task's actual start: a task does not end before it begins."
    );
  }
  return { moment: declared, declared };
}

export async function setTaskStatus(
  id: string,
  status: TaskStatus,
  actorId: string | null,
  /** Día en que el cambio realmente ocurrió, "YYYY-MM-DD". Omitirlo = ahora. */
  occurredOn?: string | null
) {
  const before = await prisma.task.findFirst({
    where: { id },
    select: {
      id: true,
      status: true,
      parentId: true,
      projectId: true,
      completedAt: true,
      actualStart: true,
      spentHours: true,
    },
  });
  if (!before) throw new NotFoundError("The task does not exist.");

  const completing = status === "COMPLETED";
  const now = new Date();
  const { moment, declared } = sealingMoment(
    occurredOn,
    now,
    before.actualStart,
    completing
  );

  // El inicio real se sella una sola vez: si la tarea vuelve a "en progreso",
  // sigue valiendo cuándo arrancó de verdad.
  const starting = status === "IN_PROGRESS" && before.actualStart === null;
  const actualStart = starting ? moment : before.actualStart;

  // Al completar se cierra el tramo y se derivan las horas utilizadas de los
  // días hábiles transcurridos. Al reabrir, el fin se borra: la tarea no
  // terminó.
  const actualEnd = completing ? moment : null;
  const derivedSpent = completing
    ? workingHoursBetween(actualStart, actualEnd)
    : null;

  await prisma.task.update({
    where: { id },
    data: {
      status,
      ...(starting ? { actualStart: moment } : {}),
      actualEnd,
      ...(completing ? { progress: 100 } : {}),
      ...(derivedSpent !== null ? { spentHours: derivedSpent } : {}),
      completedAt: completing ? (before.completedAt ?? moment) : null,
    },
  });
  await recomputeUpwards(id, before.projectId);

  await logActivity({
    actorId,
    action: "STATUS_CHANGE",
    entityType: "Task",
    entityId: id,
    field: "status",
    oldValue: before.status,
    newValue: status,
    occurredOn: declared,
  });
}

export async function deleteTask(id: string, actorId: string | null) {
  const before = await prisma.task.findFirst({
    where: { id },
    select: { id: true, title: true, parentId: true, projectId: true },
  });
  if (!before) throw new NotFoundError("The task does not exist.");

  /*
    El subárbol y los bloqueos y comentarios de cada tarea los arrastra la
    extensión de borrado lógico, que reproduce las cascadas declaradas en el
    esquema. Antes esto marcaba el subárbol a mano con `updateMany`, que no pasa
    por esa extensión: las subtareas caían, pero los bloqueos y comentarios de
    la tarea quedaban sueltos.
  */
  await prisma.task.delete({ where: { id } });

  await recomputeUpwards(before.parentId, before.projectId);
  await logActivity({
    actorId,
    action: "DELETE",
    entityType: "Task",
    entityId: id,
    oldValue: before.title,
  });
}

/**
 * Pasa una tarea a BLOQUEADO y registra el motivo como `Blocker`.
 *
 * Si la tarea ya tenía un bloqueo abierto se actualiza ese en vez de acumular
 * otro: lo que interesa es el motivo vigente, no el historial de reintentos.
 */
export async function blockTask(
  id: string,
  input: {
    projectId: string;
    description: string;
    ownerId: string | null;
    expectedResolutionAt: string | null;
  },
  actorId: string | null
) {
  const existing = await prisma.blocker.findFirst({
    where: { taskId: id, status: { not: "RESOLVED" } },
    orderBy: { detectedAt: "desc" },
  });

  const data = {
    description: input.description,
    ownerId: input.ownerId,
    expectedResolutionAt: fromDateInput(input.expectedResolutionAt),
  };

  const blocker = existing
    ? await prisma.blocker.update({ where: { id: existing.id }, data })
    : await prisma.blocker.create({
        data: { ...data, taskId: id, projectId: input.projectId, status: "OPEN" },
      });

  await logActivity({
    actorId,
    action: existing ? "UPDATE" : "CREATE",
    entityType: "Blocker",
    entityId: blocker.id,
    field: "description",
    newValue: input.description,
  });

  await setTaskStatus(id, "BLOCKED", actorId);
  return blocker;
}

/**
 * Al sacar una tarea de BLOQUEADO, sus bloqueos abiertos se dan por resueltos:
 * dejar un bloqueo abierto sobre una tarea que ya avanza ensucia los informes.
 */
export async function resolveTaskBlockers(id: string, actorId: string | null) {
  const open = await prisma.blocker.findMany({
    where: { taskId: id, status: { not: "RESOLVED" } },
    select: { id: true },
  });
  if (open.length === 0) return;

  await prisma.blocker.updateMany({
    where: { id: { in: open.map((b) => b.id) } },
    data: { status: "RESOLVED", resolvedAt: new Date() },
  });
  for (const b of open) {
    await logActivity({
      actorId,
      action: "STATUS_CHANGE",
      entityType: "Blocker",
      entityId: b.id,
      field: "status",
      newValue: "RESOLVED",
    });
  }
}

/**
 * Escribe el estado de un criterio de aceptación dentro del texto de la tarea
 * y devuelve el texto resultante, para que quien llamó pueda quedarse con la
 * versión de verdad en vez de la que tenía en pantalla.
 *
 * Que el texto no cambie NO es un error: significa que el criterio ya estaba
 * en ese estado (dos pestañas abiertas, un doble click). Sólo falla si el
 * índice no corresponde a ningún criterio.
 */
export async function setAcceptanceCriterion(
  id: string,
  index: number,
  checked: boolean,
  actorId: string | null
): Promise<string> {
  const task = await prisma.task.findFirst({
    where: { id },
    select: { id: true, acceptanceCriteria: true },
  });
  if (!task) throw new NotFoundError("The task does not exist.");

  const before = task.acceptanceCriteria ?? "";
  if (index < 0 || index >= parseChecklist(before).length) {
    throw new NotFoundError("That criterion no longer exists.");
  }

  const after = toggleChecklistItem(before, index, checked);
  if (after === before) return before;

  await prisma.task.update({
    where: { id },
    data: { acceptanceCriteria: after },
  });

  await logActivity({
    actorId,
    action: "UPDATE",
    entityType: "Task",
    entityId: id,
    field: "acceptanceCriteria",
    // El texto completo sería ilegible en el historial; alcanza con el criterio.
    newValue: `${checked ? "cumplido" : "pendiente"}: ${
      parseChecklist(after)[index]?.text ?? ""
    }`.slice(0, 500),
  });
  return after;
}
