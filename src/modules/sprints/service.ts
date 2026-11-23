import "server-only";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/audit";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { SPRINT_MS, generateSprintsForYear, sprintName } from "@/lib/business";

export interface GenerateResult {
  created: number;
  skipped: number;
  /** De dónde salió el sprint 1: del calendario o de lo que ya había. */
  anchoredTo: "calendario" | "sprints existentes";
}

/**
 * Crea los sprints de un año para un squad, con la cadencia quincenal.
 *
 * Si el squad ya tiene sprints de ese año —típicamente importados de Azure
 * DevOps— la generación **se ancla a ellos** en vez de al calendario. Sin eso,
 * un squad con sprints importados terminaría con dos numeraciones distintas para
 * el mismo año, y la restricción de unicidad haría fallar la mitad.
 *
 * Es re-ejecutable: los que ya existen se saltean, no se pisan. Correrlo dos
 * veces no cambia nada.
 */
export async function generateSprints(
  year: number,
  actorId: string | null
): Promise<GenerateResult> {
  if (year < 2020 || year > 2100) throw new ValidationError("Year out of range.");

  const existentes = await prisma.sprint.findMany({
    where: { year },
    orderBy: { number: "asc" },
    select: { number: true, startDate: true },
  });

  /*
    El ancla se retrocede desde el sprint más temprano usando **su número
    guardado**, no uno derivado de la fecha. El guardado es el autoritativo: es
    sobre el que está la restricción de unicidad, y es el que la gente ve. Si se
    derivara y los dos discreparan, la generación se numeraría distinto que lo
    que ya está y chocaría.
  */
  let anchor: Date | undefined;
  if (existentes.length > 0) {
    const primero = existentes[0];
    anchor = new Date(primero.startDate.getTime() - (primero.number - 1) * SPRINT_MS);
  }

  const ocupados = new Set(existentes.map((s) => s.number));
  const plan = generateSprintsForYear(year, anchor);
  const faltantes = plan.filter((s) => !ocupados.has(s.number));

  if (faltantes.length > 0) {
    await prisma.sprint.createMany({
      data: faltantes.map((s) => ({
        year,
        number: s.number,
        name: sprintName(year, s.number),
        startDate: s.startDate,
        endDate: s.endDate,
      })),
    });
  }

  await logActivity({
    actorId,
    action: "CREATE",
    entityType: "Sprint",
    entityId: String(year),
    newValue: `${faltantes.length} sprints for ${year}`,
  });

  return {
    created: faltantes.length,
    skipped: plan.length - faltantes.length,
    anchoredTo: anchor ? "sprints existentes" : "calendario",
  };
}

/**
 * Borra un sprint. Se impide si tiene trabajo o capacidad cargada: las tareas
 * quedarían sin período y las horas declaradas se perderían sin aviso.
 */
export async function deleteSprint(id: string, actorId: string | null) {
  const before = await prisma.sprint.findFirst({
    where: { id },
    select: {
      id: true,
      name: true,
      _count: { select: { tasks: true, capacities: true } },
    },
  });
  if (!before) throw new NotFoundError("The sprint does not exist.");
  if (before._count.tasks > 0) {
    throw new ValidationError(
      `Cannot delete: it has ${before._count.tasks} ${
        before._count.tasks === 1 ? "tarea" : "tareas"
      }.`
    );
  }
  if (before._count.capacities > 0) {
    throw new ValidationError(
      "Cannot delete: it has per-person capacity entered."
    );
  }

  await prisma.sprint.delete({ where: { id } });

  await logActivity({
    actorId,
    action: "DELETE",
    entityType: "Sprint",
    entityId: id,
    oldValue: before.name,
  });
}
