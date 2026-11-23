import "server-only";
import { squadWhere } from "@/lib/squad-filter";
import { prisma } from "@/lib/prisma";
import { capacityStatus, ownShare } from "@/lib/business";

/** Carga de una persona en un sprint: lo asignado contra lo disponible. */
export interface PersonLoad {
  userId: string;
  name: string | null;
  email: string;
  image: string | null;
  /** Horas disponibles declaradas. `null` = no se cargó capacidad. */
  availableHours: number | null;
  demandHours: number;
  taskCount: number;
  /** Cuántas de sus tareas tienen estimación cargada. */
  estimatedCount: number;
  semaphore: "GREEN" | "YELLOW" | "RED" | null;
  ratio: number | null;
}

export interface SprintLoad {
  id: string;
  name: string;
  startDate: Date;
  endDate: Date;
  isCurrent: boolean;
  people: PersonLoad[];
  totalAvailable: number;
  totalDemand: number;
  taskCount: number;
  estimatedCount: number;
  /**
   * Trabajo del sprint sin responsable activo —nadie, o alguien dado de baja—:
   * no se le puede imputar a nadie.
   */
  unassignedHours: number;
}

/** Trabajo que todavía no entró a ningún sprint. */
export interface BacklogSummary {
  taskCount: number;
  estimatedHours: number;
  estimatedCount: number;
}

/** Sólo cuenta el trabajo vivo: lo cerrado o cancelado no consume capacidad. */
const OPEN_STATUSES = ["NOT_STARTED", "PLANNED", "IN_PROGRESS", "IN_REVIEW", "BLOCKED"] as const;

type Hours = { toString(): string } | null;

/**
 * Lo que una tarea suma a la demanda: su estimación menos lo que ya desglosaron
 * sus hijas. Con las derivadas de las hijas —las mantiene `recomputeHours` con
 * `sumSubtree`— y, si faltaran, sus horas propias.
 */
function shareOf(task: {
  estimatedHours: Hours;
  subtasks: Array<{ derivedEstimatedHours: Hours; estimatedHours: Hours }>;
}): number {
  const num = (h: Hours) => (h == null ? null : Number(h));
  return ownShare(
    num(task.estimatedHours),
    task.subtasks.map((c) => num(c.derivedEstimatedHours) ?? num(c.estimatedHours))
  );
}

export async function listSprintLoads(
  squadIds: string[] | null,
  now: Date = new Date()
): Promise<SprintLoad[]> {
  const sprints = await prisma.sprint.findMany({
    orderBy: { startDate: "asc" },
    include: {
      capacities: {
        /*
          El calendario es del área, así que un sprint trae la capacidad que cargó
          cualquier squad. Sumar la de gente ajena inflaba la disponibilidad.
        */
        where: {
          user: { isActive: true, ...(squadIds ? { squadId: { in: squadIds } } : {}) },
        },
        include: {
          user: { select: { id: true, name: true, email: true, image: true } },
        },
      },
      tasks: {
        /*
          El squad ahora acota las TAREAS y no los sprints: el calendario es del
          área y todos lo comparten, así que la demanda de un squad son sus
          tareas dentro de esos sprints comunes.
        */
        where: {
          status: { in: [...OPEN_STATUSES] },
          ...(squadIds ? { project: { roadmap: squadWhere(squadIds) } } : {}),
        },
        select: {
          id: true,
          estimatedHours: true,
          subtasks: { select: { derivedEstimatedHours: true, estimatedHours: true } },
          assignees: {
            where: { isOwner: true },
            select: {
              user: {
                select: { id: true, name: true, email: true, image: true, isActive: true },
              },
            },
          },
        },
      },
    },
  });

  return sprints.map((sprint) => {
    // Cada tarea aporta a su responsable la parte que sus hijas no cubren
    // (`ownShare`), no sus derivadas: una subtarea puede tener otro responsable
    // que su padre, y sumar las propias de todas contaba dos veces el desglose.
    const byUser = new Map<string, PersonLoad>();
    let unassignedHours = 0;
    let estimatedCount = 0;

    const upsert = (u: {
      id: string;
      name: string | null;
      email: string;
      image: string | null;
    }): PersonLoad => {
      const existing = byUser.get(u.id);
      if (existing) return existing;
      const created: PersonLoad = {
        userId: u.id,
        name: u.name,
        email: u.email,
        image: u.image,
        availableHours: null,
        demandHours: 0,
        taskCount: 0,
        estimatedCount: 0,
        semaphore: null,
        ratio: null,
      };
      byUser.set(u.id, created);
      return created;
    };

    for (const cap of sprint.capacities) {
      upsert(cap.user).availableHours = Number(cap.availableHours);
    }

    for (const task of sprint.tasks) {
      const estimated = task.estimatedHours != null;
      const hours = shareOf(task);
      if (estimated) estimatedCount += 1;
      // Una persona dada de baja no tiene capacidad que comparar: su trabajo
      // queda como sin responsable, a la vista, hasta que alguien lo tome.
      const owner = task.assignees[0]?.user;
      if (!owner || !owner.isActive) {
        unassignedHours += hours;
        continue;
      }
      const load = upsert(owner);
      load.demandHours += hours;
      load.taskCount += 1;
      if (estimated) load.estimatedCount += 1;
    }

    const people = [...byUser.values()]
      .map((p) => {
        const status = capacityStatus(p.demandHours, p.availableHours);
        return { ...p, semaphore: status?.semaphore ?? null, ratio: status?.ratio ?? null };
      })
      .sort((a, b) => b.demandHours - a.demandHours);

    return {
      id: sprint.id,
      name: sprint.name,
      startDate: sprint.startDate,
      endDate: sprint.endDate,
      isCurrent: sprint.startDate <= now && now <= sprint.endDate,
      people,
      totalAvailable: people.reduce((s, p) => s + (p.availableHours ?? 0), 0),
      totalDemand: people.reduce((s, p) => s + p.demandHours, 0) + unassignedHours,
      taskCount: sprint.tasks.length,
      estimatedCount,
      unassignedHours,
    };
  });
}

/**
 * Trabajo abierto sin sprint asignado. Queda fuera del cálculo de capacidad a
 * propósito —no está comprometido a ningún período— pero se muestra para que
 * se vea cuánto hay esperando.
 */
export async function getBacklogSummary(squadIds: string[] | null): Promise<BacklogSummary> {
  const tasks = await prisma.task.findMany({
    where: {
      sprintId: null,
      status: { in: [...OPEN_STATUSES] },
      ...(squadIds ? { project: { roadmap: squadWhere(squadIds) } } : {}),
    },
    select: {
      estimatedHours: true,
      subtasks: { select: { derivedEstimatedHours: true, estimatedHours: true } },
    },
  });
  return {
    taskCount: tasks.length,
    estimatedHours: tasks.reduce((s, t) => s + shareOf(t), 0),
    estimatedCount: tasks.filter((t) => t.estimatedHours != null).length,
  };
}

/**
 * Personas del squad que pueden recibir capacidad.
 *
 * Devolver vacío significa dos cosas distintas y el llamador tiene que poder
 * separarlas: con `squadIds` puesto es "este squad no tiene a nadie asignado";
 * sin él es "no hay usuarios activos". La primera es un dato que falta cargar y
 * hay que decirlo, porque una lista vacía se lee como "nadie tiene horas".
 *
 * Deliberadamente **sin fallback** a mostrar a todos —al revés que los
 * selectores de responsable en `splitBySquad`—. Ahí mostrar de más sólo ofrece
 * una opción que no hacía falta; acá repartiría las horas de un sprint entre
 * gente de otro squad, y eso no es un recorte flojo sino un número equivocado.
 */
export async function listSquadMembers(squadIds: string[] | null) {
  return prisma.user.findMany({
    where: { isActive: true, ...(squadIds ? { squadId: { in: squadIds } } : {}) },
    select: { id: true, name: true, email: true },
    orderBy: { email: "asc" },
  });
}

/**
 * Modelo de capacidad que rige para lo que se está mirando. El modo por atención
 * es de un squad: sólo aplica con ese squad elegido. Una tribu o "todos" mezclan
 * squads con modos distintos, y ahí rige el de horas, que es el de siempre.
 */
export async function getCapacityModel(
  squadId: string | null
): Promise<{ model: "HOURS" | "ATTENTION"; wipLimit: number }> {
  if (!squadId) return { model: "HOURS", wipLimit: 3 };
  const squad = await prisma.squad.findFirst({
    where: { id: squadId },
    select: { capacityModel: true, wipLimit: true },
  });
  return { model: squad?.capacityModel ?? "HOURS", wipLimit: squad?.wipLimit ?? 3 };
}
