import "server-only";
import { prisma } from "@/lib/prisma";
import {
  WORK_HOURS_PER_DAY,
  attentionStatus,
  isFront,
  ktloHours,
  ktloShare,
  median,
  wipSemaphore,
  workingHoursBetween,
} from "@/lib/business";

/*
  Capacidad por atención humana: para un squad que trabaja con agentes en
  paralelo, las horas de ejecución no miden lo que se agota. Ver
  docs/capacidad.md y la spec `capacity-planning`.
*/

type Light = "GREEN" | "YELLOW" | "RED";
type Size = "S" | "M" | "L";
const SIZES: Size[] = ["S", "M", "L"];

export type SizeCounts = Record<Size, number>;

export interface KtloFigure {
  hours: number;
  /** De dónde salió: lo real si se cargó, si no lo planificado. */
  source: "actual" | "planned" | "mixed";
  /** Proporción del foco; `null` sin foco cargado con qué comparar. */
  ratio: number | null;
}

export interface PersonAttention {
  userId: string;
  name: string | null;
  email: string;
  /** Frentes en curso. Sólo en el sprint en curso; `null` en los futuros. */
  wip: number | null;
  wipSemaphore: Light | null;
  sizes: SizeCounts;
  unsized: number;
  /** Horas de foco declaradas; `null` = no se cargaron. */
  focusHours: number | null;
  ktlo: KtloFigure | null;
  ktloPlannedHours: number | null;
  ktloActualHours: number | null;
  status: Light | null;
}

export interface SprintAttention {
  id: string;
  name: string;
  startDate: Date;
  endDate: Date;
  isCurrent: boolean;
  wipLimit: number;
  /** Suma de frentes del squad; `null` fuera del sprint en curso. */
  wip: number | null;
  sizes: SizeCounts;
  unsized: number;
  /** Tareas L sin subtareas vivas: la señal de que hay que dividir. */
  largeUndivided: number;
  /** Tareas KTLO abiertas en el sprint: no entran al WIP ni a los tamaños. */
  ktloTasks: number;
  /**
   * Frentes en curso a nombre de personas dadas de baja: no son WIP de nadie,
   * pero hay que reasignarlos. `null` fuera del sprint en curso.
   */
  inactiveOwnerFronts: number | null;
  ktlo: KtloFigure | null;
  focusHours: number;
  closed: {
    count: number;
    /** Mediana de días hábiles de "en curso" a "terminada", por tamaño. */
    medianDays: Record<Size, number | null>;
    /** Cerradas sin fecha real de arranque: cuentan, pero no entran a la mediana. */
    withoutStart: number;
  };
  people: PersonAttention[];
}

const OPEN_STATUSES = ["NOT_STARTED", "PLANNED", "IN_PROGRESS", "IN_REVIEW", "BLOCKED"] as const;
const zeroSizes = (): SizeCounts => ({ S: 0, M: 0, L: 0 });
const num = (v: { toString(): string } | null) => (v == null ? null : Number(v));

/**
 * Métricas de atención de un squad, por sprint vigente o futuro.
 *
 * El WIP es el estado de ahora, así que sólo tiene sentido en el sprint en
 * curso; las tarjetas de sprints futuros muestran composición y KTLO planificado.
 */
export async function listSprintAttention(
  squadId: string,
  wipLimit: number,
  now: Date = new Date()
): Promise<SprintAttention[]> {
  const ofSquad = { project: { roadmap: { squadId } } };

  const sprints = await prisma.sprint.findMany({
    where: { endDate: { gte: now } },
    orderBy: { startDate: "asc" },
    include: {
      capacities: {
        where: { user: { squadId, isActive: true } },
        include: { user: { select: { id: true, name: true, email: true } } },
      },
      tasks: {
        where: { status: { in: [...OPEN_STATUSES] }, ...ofSquad },
        select: {
          size: true,
          workKind: true,
          subtasks: { where: { status: { not: "CANCELLED" } }, select: { id: true } },
          assignees: {
            where: { isOwner: true },
            select: {
              user: { select: { id: true, name: true, email: true, isActive: true } },
            },
          },
        },
      },
    },
  });
  if (sprints.length === 0) return [];

  const attending = await prisma.task.findMany({
    where: { status: { in: ["IN_PROGRESS", "IN_REVIEW"] }, ...ofSquad },
    select: {
      status: true,
      workKind: true,
      assignees: {
        where: { isOwner: true },
        select: { user: { select: { id: true, name: true, email: true, isActive: true } } },
      },
      parent: {
        select: {
          status: true,
          assignees: { where: { isOwner: true }, select: { userId: true } },
        },
      },
    },
  });
  const fronts = new Map<string, number>();
  const frontOwners = new Map<string, { id: string; name: string | null; email: string }>();
  let inactiveOwnerFronts = 0;
  for (const t of attending) {
    const owner = t.assignees[0]?.user ?? null;
    const front = isFront({
      status: t.status,
      ownerId: owner?.id ?? null,
      workKind: t.workKind,
      parent: t.parent
        ? { status: t.parent.status, ownerId: t.parent.assignees[0]?.userId ?? null }
        : null,
    });
    // Quien está dado de baja no tiene atención que se agote: su frente no es
    // WIP de nadie, y se cuenta aparte para que no desaparezca.
    if (front && owner && !owner.isActive) {
      inactiveOwnerFronts += 1;
    } else if (front && owner) {
      fronts.set(owner.id, (fronts.get(owner.id) ?? 0) + 1);
      frontOwners.set(owner.id, owner);
    }
  }

  const closedTasks = await prisma.task.findMany({
    where: {
      status: "COMPLETED",
      actualEnd: { gte: sprints[0].startDate, lte: sprints[sprints.length - 1].endDate },
      ...ofSquad,
    },
    select: { size: true, actualStart: true, actualEnd: true },
  });

  return sprints.map((sprint) => {
    const isCurrent = sprint.startDate <= now && now <= sprint.endDate;

    type Row = PersonAttention;
    const rows = new Map<string, Row>();
    const row = (u: { id: string; name: string | null; email: string }): Row => {
      let r = rows.get(u.id);
      if (!r) {
        r = {
          userId: u.id,
          name: u.name,
          email: u.email,
          wip: null,
          wipSemaphore: null,
          sizes: zeroSizes(),
          unsized: 0,
          focusHours: null,
          ktlo: null,
          ktloPlannedHours: null,
          ktloActualHours: null,
          status: null,
        };
        rows.set(u.id, r);
      }
      return r;
    };

    for (const cap of sprint.capacities) {
      const r = row(cap.user);
      r.focusHours = Number(cap.availableHours);
      r.ktloPlannedHours = num(cap.ktloPlannedHours);
      r.ktloActualHours = num(cap.ktloActualHours);
    }

    const sizes = zeroSizes();
    let unsized = 0;
    let largeUndivided = 0;
    let ktloTasks = 0;
    for (const t of sprint.tasks) {
      if (t.workKind === "KTLO") {
        ktloTasks += 1;
        continue;
      }
      const owner = t.assignees[0]?.user;
      const r = owner?.isActive ? row(owner) : null;
      if (t.size) {
        sizes[t.size] += 1;
        if (r) r.sizes[t.size] += 1;
        if (t.size === "L" && t.subtasks.length === 0) largeUndivided += 1;
      } else {
        unsized += 1;
        if (r) r.unsized += 1;
      }
    }

    if (isCurrent) {
      for (const owner of frontOwners.values()) row(owner);
      for (const r of rows.values()) {
        r.wip = fronts.get(r.userId) ?? 0;
        r.wipSemaphore = wipSemaphore(r.wip, wipLimit);
      }
    }

    // KTLO del sprint: sólo de quien tiene foco, para que el KTLO de quien no
    // lo cargó no infle el porcentaje.
    let ktloSum = 0;
    let focusWithKtlo = 0;
    const sources = new Set<"actual" | "planned">();
    for (const r of rows.values()) {
      const k = ktloHours(r.ktloPlannedHours, r.ktloActualHours);
      if (k) {
        r.ktlo = { hours: k.hours, source: k.source, ratio: ktloShare(k.hours, r.focusHours) };
        sources.add(k.source);
        ktloSum += k.hours;
        if (r.focusHours != null && r.focusHours > 0) focusWithKtlo += r.focusHours;
      }
      r.status = attentionStatus(r.wipSemaphore, r.ktlo?.ratio ?? null);
    }
    const ktlo: KtloFigure | null =
      sources.size === 0
        ? null
        : {
            hours: ktloSum,
            source: sources.size > 1 ? "mixed" : [...sources][0],
            ratio: ktloShare(
              [...rows.values()]
                .filter((r) => r.ktlo && r.focusHours != null && r.focusHours > 0)
                .reduce((s, r) => s + (r.ktlo?.hours ?? 0), 0),
              focusWithKtlo
            ),
          };

    const closedHere = closedTasks.filter(
      (t) => t.actualEnd && t.actualEnd >= sprint.startDate && t.actualEnd <= sprint.endDate
    );
    const days: Record<Size, number[]> = { S: [], M: [], L: [] };
    let withoutStart = 0;
    for (const t of closedHere) {
      if (!t.actualStart) {
        withoutStart += 1;
        continue;
      }
      const hours = workingHoursBetween(t.actualStart, t.actualEnd);
      if (t.size && hours != null) days[t.size].push(hours / WORK_HOURS_PER_DAY);
    }

    const people = [...rows.values()].sort(
      (a, b) => (b.wip ?? 0) - (a.wip ?? 0) || (a.name ?? a.email).localeCompare(b.name ?? b.email)
    );

    return {
      id: sprint.id,
      name: sprint.name,
      startDate: sprint.startDate,
      endDate: sprint.endDate,
      isCurrent,
      wipLimit,
      wip: isCurrent ? people.reduce((s, p) => s + (p.wip ?? 0), 0) : null,
      sizes,
      unsized,
      largeUndivided,
      ktloTasks,
      inactiveOwnerFronts: isCurrent ? inactiveOwnerFronts : null,
      ktlo,
      focusHours: people.reduce((s, p) => s + (p.focusHours ?? 0), 0),
      closed: {
        count: closedHere.length,
        medianDays: { S: median(days.S), M: median(days.M), L: median(days.L) },
        withoutStart,
      },
      people,
    };
  });
}

export { SIZES };
