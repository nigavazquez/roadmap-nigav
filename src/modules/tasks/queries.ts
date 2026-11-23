import "server-only";
import { squadWhere, taskScope } from "@/lib/squad-filter";
import { VIEW_LIMIT } from "@/lib/limits";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { whereForSprints } from "@/lib/filters";
import { fromDateInput, toDateInputValue } from "@/lib/dates";
import { listTagCatalog } from "@/modules/tags/queries";

const assigneeInclude = {
  assignees: {
    include: { user: { select: { id: true, name: true, email: true, image: true } } },
  },
} satisfies Prisma.TaskInclude;

export type TaskWithAssignees = Prisma.TaskGetPayload<{
  include: typeof assigneeInclude;
}>;

/** Contexto que necesita el detalle de la tarea, resuelto en la misma consulta. */
const treeInclude = {
  ...assigneeInclude,
  phase: { select: { id: true, name: true } },
  sprint: { select: { id: true, name: true } },
  blockers: {
    where: { status: { not: "RESOLVED" } },
    orderBy: { detectedAt: "desc" },
    take: 1,
    select: { id: true, description: true },
  },
} satisfies Prisma.TaskInclude;

export type TaskNode = Prisma.TaskGetPayload<{ include: typeof treeInclude }> & {
  subtasks: TaskNode[];
};

/** Devuelve las tareas de un proyecto como árbol (subtareas anidadas). */
export async function listProjectTaskTree(projectId: string): Promise<TaskNode[]> {
  const tasks = await prisma.task.findMany({
    where: { projectId },
    orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
    // Trae fase, sprint y bloqueo vigente para poder abrir el detalle de la
    // tarea desde el árbol sin una consulta por fila.
    include: treeInclude,
  });

  const nodes = new Map<string, TaskNode>();
  for (const t of tasks) nodes.set(t.id, { ...t, subtasks: [] });

  const roots: TaskNode[] = [];
  for (const t of tasks) {
    const node = nodes.get(t.id)!;
    if (t.parentId && nodes.has(t.parentId)) {
      nodes.get(t.parentId)!.subtasks.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}

/** Tarea individual con sus asignados (para el formulario de edición). */
export async function getTask(id: string) {
  return prisma.task.findFirst({
    where: { id },
    include: assigneeInclude,
  });
}

// --- Tablero Kanban -------------------------------------------------------

/**
 * Filtro de sprint del tablero.
 *   · un id       → sólo ese sprint
 *   · "backlog"   → tareas sin sprint asignado
 *   · "all"       → sin filtrar
 */
export type SprintFilter = string | "backlog" | "all";

/**
 * Filtro por responsable: un id, o `"none"` para el trabajo sin dueño.
 *
 * "Sin responsable" no es un caso de borde: la mitad del tablero está así, y
 * verlo junto es la única forma de repartirlo.
 */
export type AssigneeFilter = string | "none";

export async function listTasksForBoard(filters: {
  projectId?: string;
  roadmapId?: string;
  squadIds?: string[] | null;
  sprint?: SprintFilter;
  assignee?: AssigneeFilter;
  /** Slug de una etiqueta. Una sola: es lo que ofrece el filtro. */
  tag?: string;
}) {
  const { projectId, roadmapId, squadIds, sprint, assignee, tag } = filters;
  // Roadmap y alcance van en un solo `project`: dos claves iguales se pisan.
  const projectFilter = {
    ...(roadmapId ? { roadmapId } : {}),
    ...(squadIds ? { roadmap: squadWhere(squadIds) } : {}),
  };
  const sprintWhere = whereForSprints(sprint);

  const assigneeWhere: Prisma.TaskWhereInput = !assignee
    ? {}
    : assignee === "none"
      ? { assignees: { none: {} } }
      : { assignees: { some: { userId: assignee } } };

  const where: Prisma.TaskWhereInput = {
    ...(projectId ? { projectId } : {}),
    ...(Object.keys(projectFilter).length ? { project: projectFilter } : {}),
    ...sprintWhere,
    ...assigneeWhere,
    ...(tag ? { tags: { some: { tag: { slug: tag } } } } : {}),
  };

  return prisma.task.findMany({
    where,
    orderBy: [{ priority: "asc" }, { dueDate: "asc" }, { createdAt: "asc" }],
    // El tablero no pagina: trae el recorte entero y lo manda al navegador.
    // Con techo, el caso malo es "esto está recortado" y no una pantalla que
    // no vuelve. El orden es por prioridad, así que lo que se corta es lo menos
    // urgente.
    take: VIEW_LIMIT,
    include: {
      project: { select: { id: true, name: true } },
      phase: { select: { id: true, name: true } },
      sprint: { select: { id: true, name: true } },
      assignees: {
        include: { user: { select: { id: true, name: true, email: true } } },
      },
      // Motivo del bloqueo, para poder verlo en la tarjeta sin abrir la tarea.
      blockers: {
        where: { status: { not: "RESOLVED" } },
        orderBy: { detectedAt: "desc" },
        take: 1,
        select: { id: true, description: true, expectedResolutionAt: true },
      },
      // Sólo el estado de cada subtarea: alcanza para contar y para calcular el
      // avance con `progressFromChildren`, la misma función que mantiene
      // `derivedProgress`. Traer el estado en vez de dos `_count` filtrados es
      // lo que garantiza que la barra de la tarjeta no pueda discrepar del
      // avance guardado.
      subtasks: { select: { status: true } },
      // Las etiquetas van a la tarjeta: son el eje que la jerarquía no dice, y
      // verlas sin abrir la tarea es para lo que sirven.
      tags: {
        orderBy: { createdAt: "asc" },
        select: { tag: { select: { name: true, slug: true } } },
      },
    },
  });
}

// --- Vista de lista global ------------------------------------------------

export interface TaskListParams {
  q?: string;
  roadmapId?: string;
  projectId?: string;
  status?: string;
  priority?: string;
  ownerId?: string;
  overdue?: boolean;
  unassigned?: boolean;
  phaseId?: string;
  /** Id de sprint, o "backlog" para las que no tienen ninguno. */
  sprint?: string;
  /** Sólo las que quedaron sin fase, para poder reubicarlas. */
  noPhase?: boolean;
  /** Slug de una etiqueta. Una sola: es lo que ofrece el filtro. */
  tag?: string;
  sort?: string;
  dir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
  squadIds?: string[] | null;
}

const listInclude = {
  project: { select: { id: true, name: true } },
  phase: { select: { id: true, name: true } },
  sprint: { select: { id: true, name: true } },
  // El padre da contexto: sin él una subtarea se lee como tarea independiente y
  // el trabajo aparece contado dos veces en el listado.
  parent: { select: { id: true, title: true } },
  assignees: {
    where: { isOwner: true },
    include: { user: { select: { id: true, name: true, email: true } } },
    take: 1,
  },
  blockers: {
    where: { status: { not: "RESOLVED" } },
    orderBy: { detectedAt: "desc" },
    take: 1,
    select: { id: true, description: true },
  },
  tags: {
    orderBy: { createdAt: "asc" },
    select: { tag: { select: { name: true, slug: true } } },
  },
} satisfies Prisma.TaskInclude;

export type TaskListRow = Prisma.TaskGetPayload<{ include: typeof listInclude }>;

/** Instante de inicio del día de hoy en horario AR. */
function startOfTodayAR(): Date {
  return fromDateInput(toDateInputValue(new Date())) ?? new Date();
}

/** Lista paginada de tareas de todos los proyectos, con filtros y orden. */
export async function listTasksPaged(params: TaskListParams) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 20));

  // Roadmap y alcance van en un solo `project`: dos claves iguales se pisan.
  const projectFilter = {
    ...(params.roadmapId ? { roadmapId: params.roadmapId } : {}),
    ...(params.squadIds ? { roadmap: squadWhere(params.squadIds) } : {}),
  };
  const where: Prisma.TaskWhereInput = {
    ...(params.q ? { title: { contains: params.q, mode: "insensitive" } } : {}),
    ...(params.projectId ? { projectId: params.projectId } : {}),
    ...(Object.keys(projectFilter).length ? { project: projectFilter } : {}),
    ...(params.status ? { status: params.status as Prisma.TaskWhereInput["status"] } : {}),
    ...(params.priority ? { priority: params.priority as Prisma.TaskWhereInput["priority"] } : {}),
    ...(params.ownerId ? { assignees: { some: { userId: params.ownerId, isOwner: true } } } : {}),
    ...(params.unassigned ? { assignees: { none: { isOwner: true } } } : {}),
    ...(params.overdue
      ? { dueDate: { lt: startOfTodayAR() }, status: { notIn: ["COMPLETED", "CANCELLED"] } }
      : {}),
    ...(params.phaseId ? { phaseId: params.phaseId } : {}),
    // El mismo criterio que el Kanban, incluida la lista de varios sprints.
    ...whereForSprints(params.sprint),
    ...(params.noPhase ? { phaseId: null } : {}),
    ...(params.tag ? { tags: { some: { tag: { slug: params.tag } } } } : {}),
  };

  const dir = params.dir === "desc" ? "desc" : "asc";
  const orderBy: Prisma.TaskOrderByWithRelationInput[] = [];
  switch (params.sort) {
    case "dueDate":
      orderBy.push({ dueDate: dir });
      break;
    case "title":
      orderBy.push({ title: dir });
      break;
    case "status":
      orderBy.push({ status: dir });
      break;
    case "progress":
      orderBy.push({ progress: dir });
      break;
    default:
      orderBy.push({ priority: dir }, { dueDate: "asc" });
  }

  const [items, total] = await Promise.all([
    prisma.task.findMany({
      where,
      orderBy,
      include: listInclude,
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.task.count({ where }),
  ]);

  return { items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
}

/** Contexto mínimo para autorización (proyecto + asignados). */
/**
 * Todo lo que necesita el detalle de una tarea, en una consulta.
 *
 * Existe para abrir el modal desde vistas que no tienen ese contexto cargado
 * —el Gantt son 225 filas— sin mandar los datos de todas las tareas por las
 * dudas. Se resuelve al abrir.
 */
export async function getTaskDetail(id: string, squadIds?: string[] | null) {
  const task = await prisma.task.findFirst({
    // `squadIds` acota igual que los listados: la ficha se abre por id desde
    // cualquier lado —el Gantt, un enlace pegado en un chat— y ese camino no
    // puede ser la puerta de atrás del límite de la tribu.
    where: { id, ...taskScope(squadIds) },
    include: {
      ...assigneeInclude,
      project: { select: { id: true, name: true } },
      phase: { select: { name: true } },
      sprint: { select: { name: true } },
      parent: { select: { id: true, title: true } },
      blockers: {
        where: { status: { not: "RESOLVED" } },
        orderBy: { detectedAt: "desc" },
        take: 1,
        select: { description: true },
      },
      _count: { select: { subtasks: true } },
      tags: {
        orderBy: { createdAt: "asc" },
        select: { tag: { select: { name: true, slug: true } } },
      },
    },
  });
  if (!task) return null;
  const owner = task.assignees.find((a) => a.isOwner)?.user;

  // Las opciones para editar van con el detalle: son tres listas cortas del
  // proyecto y del área, se piden una sola vez al abrir el panel, y sin ellas
  // habría que mandar a la persona a la pantalla del proyecto para cambiar un
  // responsable.
  const [phases, sprints, users, tagCatalog] = await Promise.all([
    prisma.phase.findMany({
      where: { projectId: task.projectId },
      orderBy: { order: "asc" },
      select: { id: true, name: true },
    }),
    prisma.sprint.findMany({
      orderBy: { startDate: "desc" },
      select: { id: true, name: true },
    }),
    prisma.user.findMany({
      where: { isActive: true },
      orderBy: [{ name: "asc" }, { email: "asc" }],
      select: { id: true, name: true, email: true },
    }),
    // El catálogo viaja con el detalle, como las otras tres listas: el
    // autocompletado tiene que responder al primer carácter, y pedirlo recién
    // cuando alguien empieza a escribir deja el primer intento en blanco.
    listTagCatalog(squadIds),
  ]);

  return {
    task,
    projectName: task.project.name,
    phaseName: task.phase?.name ?? null,
    sprintName: task.sprint?.name ?? null,
    ownerName: owner ? (owner.name ?? owner.email) : null,
    blockerReason: task.blockers[0]?.description ?? null,
    parentId: task.parent?.id ?? null,
    parentTitle: task.parent?.title ?? null,
    subtaskCount: task._count.subtasks,
    tags: task.tags.map((t) => t.tag),
    options: {
      phases: phases.map((p) => ({ value: p.id, label: p.name })),
      sprints: sprints.map((s) => ({ value: s.id, label: s.name })),
      users: users.map((u) => ({ value: u.id, label: u.name ?? u.email })),
      tags: tagCatalog.map((t) => ({ value: t.slug, label: t.name })),
    },
  };
}

export async function getTaskContext(id: string) {
  const task = await prisma.task.findFirst({
    where: { id },
    select: { projectId: true, assignees: { select: { userId: true } } },
  });
  if (!task) return null;
  return {
    projectId: task.projectId,
    assigneeUserIds: task.assignees.map((a) => a.userId),
  };
}
