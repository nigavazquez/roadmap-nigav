import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { projectScope } from "@/lib/squad-filter";
import { VIEW_LIMIT } from "@/lib/limits";
import { toDateInputValue } from "@/lib/dates";
import type { FlowEdgeInput, FlowProjectInput } from "./layout";
import { DAY, type TicketInput } from "./agentic";
import type { MapPhaseInput, MapRelationInput, MapTaskInput } from "./map";

const ymd = (d: Date | null): string | null => toDateInputValue(d) || null;

/**
 * Proyectos del alcance con lo mínimo para dibujarlos como ramas: su rango, su
 * estado y, por tarea, cuándo cerró o vence y de quién es.
 *
 * Para un proyecto cerrado se prefiere la fecha real a la planificada —la rama
 * tiene que unirse donde de verdad terminó—; para uno abierto, el plan, que es
 * contra lo que se mide si está vencido.
 */
export async function getFlowData(filters: {
  roadmapId?: string;
  projectId?: string;
  ownerId?: string;
  squadIds?: string[] | null;
}): Promise<{ projects: FlowProjectInput[]; edges: FlowEdgeInput[]; truncated: boolean }> {
  // Con un desarrollador elegido, sus proyectos y sólo sus tareas: la pregunta
  // es en cuántos frentes está repartido, no cómo va cada proyecto entero.
  const ownerTask: Prisma.TaskWhereInput | undefined = filters.ownerId
    ? { assignees: { some: { userId: filters.ownerId, isOwner: true } } }
    : undefined;
  const where: Prisma.ProjectWhereInput = {
    ...(filters.roadmapId ? { roadmapId: filters.roadmapId } : {}),
    ...(filters.projectId ? { id: filters.projectId } : {}),
    ...(ownerTask ? { tasks: { some: ownerTask } } : {}),
    ...projectScope(filters.squadIds),
  };

  const rows = await prisma.project.findMany({
    where,
    orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
    take: VIEW_LIMIT,
    select: {
      id: true,
      name: true,
      status: true,
      progress: true,
      plannedStart: true,
      plannedEnd: true,
      actualStart: true,
      actualEnd: true,
      derivedStart: true,
      derivedEnd: true,
      dependsOn: { select: { dependsOnId: true } },
      tasks: {
        ...(ownerTask ? { where: ownerTask } : {}),
        select: {
          id: true,
          parentId: true,
          status: true,
          startDate: true,
          actualStart: true,
          dueDate: true,
          completedAt: true,
          actualEnd: true,
          assignees: {
            where: { isOwner: true },
            take: 1,
            select: { user: { select: { id: true, name: true, email: true } } },
          },
        },
      },
    },
  });

  const projects: FlowProjectInput[] = rows.map((p) => {
    const closed = p.status === "COMPLETED" || p.status === "CANCELLED";
    return {
      id: p.id,
      name: p.name,
      status: p.status,
      progress: p.progress,
      start: ymd(p.actualStart ?? p.plannedStart ?? p.derivedStart),
      end: ymd(
        closed
          ? (p.actualEnd ?? p.plannedEnd ?? p.derivedEnd)
          : (p.plannedEnd ?? p.derivedEnd)
      ),
      tasks: p.tasks.map((t) => {
        const u = t.assignees[0]?.user;
        return {
          id: t.id,
          parentId: t.parentId,
          status: t.status,
          startOn: ymd(t.actualStart ?? t.startDate),
          dueOn: ymd(t.dueDate),
          completedOn: ymd(t.actualEnd ?? t.completedAt),
          owner: u ? { id: u.id, name: u.name ?? u.email } : null,
        };
      }),
    };
  });

  // Dependencias declaradas entre proyectos: `projectId` depende de `dependsOnId`.
  const edges: FlowEdgeInput[] = rows.flatMap((p) =>
    p.dependsOn.map((d) => ({ fromId: d.dependsOnId, toId: p.id, derived: false }))
  );

  // Y las que se desprenden de las tareas: si una tarea de A precede a una de
  // B, B espera a A. En `PRECEDES`, `taskId` es la predecesora.
  const projectOfTask = new Map<string, string>();
  for (const p of rows) for (const t of p.tasks) projectOfTask.set(t.id, p.id);
  const taskIds = [...projectOfTask.keys()];
  if (taskIds.length > 0) {
    const relations = await prisma.taskRelation.findMany({
      where: { kind: "PRECEDES", taskId: { in: taskIds }, dependsOnId: { in: taskIds } },
      select: { taskId: true, dependsOnId: true },
    });
    for (const r of relations) {
      const from = projectOfTask.get(r.taskId)!;
      const to = projectOfTask.get(r.dependsOnId)!;
      if (from !== to) edges.push({ fromId: from, toId: to, derived: true });
    }
  }

  return { projects, edges, truncated: rows.length >= VIEW_LIMIT };
}

/**
 * Tickets para la vista agéntica: las hojas del alcance que estuvieron vivas
 * en la ventana, con sus transiciones de estado y la bitácora del agente.
 *
 * "Vivas en la ventana" es estar abiertas hoy o haberse tocado desde que empezó:
 * lo que cerró antes no se dibuja y no vale la pena traerlo. Las transiciones se
 * traen enteras, no desde el inicio de la ventana, porque sin la anterior no se
 * sabe en qué etapa estaba un ticket al entrar en ella.
 */
export async function getAgenticData(filters: {
  roadmapId?: string;
  projectId?: string;
  ownerId?: string;
  squadIds?: string[] | null;
  since: Date;
}): Promise<{ tickets: TicketInput[]; truncated: boolean }> {
  const rows = await prisma.task.findMany({
    where: {
      project: {
        ...(filters.roadmapId ? { roadmapId: filters.roadmapId } : {}),
        ...(filters.projectId ? { id: filters.projectId } : {}),
        ...projectScope(filters.squadIds),
      },
      ...(filters.ownerId
        ? { assignees: { some: { userId: filters.ownerId, isOwner: true } } }
        : {}),
      // Sólo hojas: una tarea con subtareas agrupa, no se construye.
      subtasks: { none: {} },
      OR: [
        { status: { in: ["IN_PROGRESS", "IN_REVIEW", "BLOCKED"] } },
        { updatedAt: { gte: filters.since } },
      ],
    },
    orderBy: { updatedAt: "desc" },
    take: VIEW_LIMIT,
    select: {
      id: true,
      code: true,
      title: true,
      status: true,
      completedAt: true,
      actualEnd: true,
      project: { select: { id: true, name: true } },
      assignees: {
        where: { isOwner: true },
        take: 1,
        select: { user: { select: { id: true, name: true, email: true } } },
      },
    },
  });

  const ids = rows.map((r) => r.id);
  const [transitions, notes] = ids.length
    ? await Promise.all([
        prisma.activityLog.findMany({
          where: { entityType: "Task", entityId: { in: ids }, field: "status" },
          orderBy: { createdAt: "asc" },
          select: { entityId: true, newValue: true, createdAt: true, occurredOn: true },
        }),
        prisma.comment.findMany({
          where: { kind: "AGENT", taskId: { in: ids }, createdAt: { gte: filters.since } },
          select: { taskId: true, createdAt: true },
        }),
      ])
    : [[], []];

  const byTask = new Map<string, { at: number; to: string }[]>();
  for (const t of transitions) {
    if (!t.newValue) continue;
    const list = byTask.get(t.entityId) ?? [];
    // `occurredOn` es el día declarado de una carga tardía y no trae hora: sólo
    // manda cuando es de otro día que el registro, y ahí se lo ubica a mediodía.
    const logged = t.createdAt.getTime();
    const declared = t.occurredOn?.getTime();
    const at =
      declared !== undefined && logged - declared > DAY ? declared + DAY / 2 : logged;
    list.push({ at, to: t.newValue });
    byTask.set(t.entityId, list);
  }
  const notesByTask = new Map<string, number[]>();
  for (const n of notes) {
    if (!n.taskId) continue;
    notesByTask.set(n.taskId, [...(notesByTask.get(n.taskId) ?? []), n.createdAt.getTime()]);
  }

  const tickets: TicketInput[] = rows.map((r) => {
    const u = r.assignees[0]?.user;
    return {
      id: r.id,
      code: r.code,
      title: r.title,
      projectId: r.project.id,
      projectName: r.project.name,
      status: r.status,
      owner: u ? { id: u.id, name: u.name ?? u.email } : null,
      transitions: (byTask.get(r.id) ?? []).sort((a, b) => a.at - b.at),
      agentNotes: notesByTask.get(r.id) ?? [],
      completedAt: (r.actualEnd ?? r.completedAt)?.getTime() ?? null,
    };
  });

  return { tickets, truncated: rows.length >= VIEW_LIMIT };
}

export type ProjectMapData = {
  id: string;
  name: string;
  status: string;
  tasks: MapTaskInput[];
  phases: MapPhaseInput[];
  relations: MapRelationInput[];
};

/**
 * Lo que hace falta para dibujar cada proyecto como mapa: sus tareas con el
 * rastro del agente, sus fases y sus precedencias.
 *
 * Los proyectos cerrados no entran: el mapa es para ver qué falta y quién lo
 * está haciendo, y un proyecto terminado no tiene frontera.
 */
export async function getProjectMaps(filters: {
  roadmapId?: string;
  projectId?: string;
  squadIds?: string[] | null;
  /**
   * Lo que sólo pide el grafo de detalle y cuesta una consulta más: retrabajo y
   * la última nota del agente. El portafolio no lo muestra.
   */
  detail?: boolean;
}): Promise<{ projects: ProjectMapData[]; truncated: boolean }> {
  const rows = await prisma.project.findMany({
    where: {
      ...(filters.roadmapId ? { roadmapId: filters.roadmapId } : {}),
      ...(filters.projectId
        ? { id: filters.projectId }
        : { status: { notIn: ["COMPLETED", "CANCELLED"] } }),
      ...projectScope(filters.squadIds),
    },
    orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
    take: VIEW_LIMIT,
    select: {
      id: true,
      name: true,
      status: true,
      phases: { select: { id: true, name: true, order: true } },
      tasks: {
        select: {
          id: true,
          code: true,
          title: true,
          status: true,
          phaseId: true,
          parentId: true,
          updatedAt: true,
          dueDate: true,
          estimatedHours: true,
          derivedEstimatedHours: true,
          startDate: true,
          actualStart: true,
          assignees: {
            where: { isOwner: true },
            take: 1,
            select: { user: { select: { id: true, name: true, email: true } } },
          },
        },
      },
    },
  });

  const taskIds = rows.flatMap((p) => p.tasks.map((t) => t.id));
  const [relations, notes] = taskIds.length
    ? await Promise.all([
        prisma.taskRelation.findMany({
          where: { kind: "PRECEDES", taskId: { in: taskIds }, dependsOnId: { in: taskIds } },
          select: { taskId: true, dependsOnId: true },
        }),
        prisma.comment.groupBy({
          by: ["taskId"],
          where: { kind: "AGENT", taskId: { in: taskIds } },
          _count: { _all: true },
          _max: { createdAt: true },
        }),
      ])
    : [[], []];

  // Retrabajo y última nota, sólo en el detalle.
  const [bounces, lastNotes] =
    filters.detail && taskIds.length
      ? await Promise.all([
          prisma.activityLog.groupBy({
            by: ["entityId"],
            where: {
              entityType: "Task",
              entityId: { in: taskIds },
              field: "status",
              oldValue: "IN_REVIEW",
              newValue: "IN_PROGRESS",
            },
            _count: { _all: true },
          }),
          prisma.comment.findMany({
            where: { kind: "AGENT", taskId: { in: taskIds } },
            orderBy: { createdAt: "desc" },
            distinct: ["taskId"],
            select: { taskId: true, content: true, createdAt: true },
          }),
        ])
      : [[], []];
  const reworkOf = new Map(bounces.map((b) => [b.entityId, b._count._all]));
  const lastNoteOf = new Map(
    lastNotes.map((n) => [
      n.taskId!,
      // Un renglón alcanza para el nodo; la nota entera está en el detalle de la tarea.
      { at: n.createdAt.getTime(), text: n.content.replace(/\s+/g, " ").slice(0, 160) },
    ])
  );

  const noteOf = new Map(
    notes.map((n) => [n.taskId!, { count: n._count._all, last: n._max.createdAt?.getTime() ?? 0 }])
  );
  const projectOf = new Map<string, string>();
  for (const p of rows) for (const t of p.tasks) projectOf.set(t.id, p.id);

  const projects: ProjectMapData[] = rows.map((p) => ({
    id: p.id,
    name: p.name,
    status: p.status,
    phases: p.phases,
    // En `PRECEDES`, `taskId` es la predecesora.
    relations: relations
      .filter((r) => projectOf.get(r.taskId) === p.id && projectOf.get(r.dependsOnId) === p.id)
      .map((r) => ({ fromId: r.taskId, toId: r.dependsOnId })),
    tasks: p.tasks.map((t) => {
      const u = t.assignees[0]?.user;
      const n = noteOf.get(t.id);
      return {
        id: t.id,
        code: t.code,
        title: t.title,
        status: t.status,
        phaseId: t.phaseId,
        parentId: t.parentId,
        owner: u ? { id: u.id, name: u.name ?? u.email } : null,
        agentNotes: n?.count ?? 0,
        lastTrace: Math.max(n?.last ?? 0, t.updatedAt.getTime()),
        dueOn: t.dueDate?.getTime() ?? null,
        startOn: (t.actualStart ?? t.startDate)?.getTime() ?? null,
        estimatedHours: Number(t.estimatedHours ?? t.derivedEstimatedHours ?? 0) || null,
        rework: reworkOf.get(t.id) ?? 0,
        lastNote: lastNoteOf.get(t.id) ?? null,
      };
    }),
  }));

  return { projects, truncated: rows.length >= VIEW_LIMIT };
}
