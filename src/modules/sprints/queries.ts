import "server-only";
import { prisma } from "@/lib/prisma";

export interface SprintOption {
  id: string;
  name: string;
  startDate: Date;
  endDate: Date;
  isCurrent: boolean;
}

/**
 * Sprints del área, del más reciente al más viejo, marcando el que contiene hoy.
 *
 * Ya no se filtran por squad: el calendario es del área y todos los squads
 * comparten los mismos sprints. El parámetro se conserva y se ignora para no
 * tocar los cinco lugares que lo pasan.
 */
export async function listSprints(
  now: Date = new Date()
): Promise<SprintOption[]> {
  const rows = await prisma.sprint.findMany({
    orderBy: { startDate: "desc" },
    select: { id: true, name: true, startDate: true, endDate: true },
  });
  return rows.map((s) => ({
    ...s,
    isCurrent: s.startDate <= now && now <= s.endDate,
  }));
}

/**
 * Sprint en curso. `null` si hoy no cae dentro de ninguno (por
 * ejemplo entre dos sprints, o si todavía no se importó ninguno).
 */
export function currentSprint(sprints: SprintOption[]): SprintOption | null {
  return sprints.find((s) => s.isCurrent) ?? null;
}

/**
 * Sprints del año con su carga, para la pantalla de configuración.
 * Trae los conteos porque son lo que decide si un sprint se puede borrar.
 */
export async function listSprintsForSettings(year?: number) {
  return prisma.sprint.findMany({
    where: year ? { year } : undefined,
    orderBy: [{ year: "desc" }, { number: "asc" }],
    select: {
      id: true,
      name: true,
      year: true,
      number: true,
      startDate: true,
      endDate: true,
      externalSource: true,
      _count: { select: { tasks: true, capacities: true } },
    },
  });
}

/** Años con al menos un sprint cargado, para el filtro. */
export async function listSprintYears(): Promise<number[]> {
  const rows = await prisma.sprint.findMany({
    distinct: ["year"],
    select: { year: true },
    orderBy: { year: "desc" },
  });
  return rows.map((r) => r.year);
}
