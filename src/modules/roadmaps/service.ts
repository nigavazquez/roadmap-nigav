import "server-only";
import type { Quarter, RoadmapStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logActivity, logChanges } from "@/lib/audit";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { periodRange, rangesOverlap, type PeriodType } from "@/lib/business";

import type { RoadmapFormInput } from "./schema";

const AUDIT_FIELDS = [
  "name",
  "year",
  "quarter",
  "squadId",
  "status",
  "startDate",
  "endDate",
  "objective",
  "budgetPlanned",
  "budgetActual",
  "notes",
] as const;

function toData(input: RoadmapFormInput) {
  // Las fechas se calculan del período, no se toman del formulario. Es lo que
  // impide que un roadmap declarado Q3 arranque en junio.
  const { startDate, endDate } = periodRange(
    input.year,
    input.quarter,
    (input.periodType ?? "QUARTER") as PeriodType
  );
  return {
    name: input.name,
    year: input.year,
    quarter: input.quarter as Quarter,
    periodType: (input.periodType ?? "QUARTER") as PeriodType,
    squadId: input.squadId,
    status: input.status as RoadmapStatus,
    startDate,
    endDate,
    objective: input.objective ?? null,
    budgetPlanned: input.budgetPlanned ?? null,
    budgetActual: input.budgetActual ?? null,
    notes: input.notes ?? null,
  };
}

/**
 * Impide que dos roadmaps del mismo squad compartan días.
 *
 * La restricción de unicidad por (squad, año, trimestre) no alcanza: un
 * trimestral de Q4 y un semestral que arranca en Q3 tienen trimestres distintos
 * y se pisan tres meses. Y con rangos superpuestos, la búsqueda del roadmap
 * vigente devuelve el primero del orden sin avisar que había dos.
 */
async function assertNoOverlap(
  data: { squadId: string; startDate: Date; endDate: Date },
  excludeId?: string
) {
  const vecinos = await prisma.roadmap.findMany({
    where: {
      squadId: data.squadId,
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { id: true, name: true, startDate: true, endDate: true },
  });
  const choque = vecinos.find(
    (v) =>
      v.startDate &&
      v.endDate &&
      rangesOverlap(data, { startDate: v.startDate, endDate: v.endDate })
  );
  if (choque) {
    throw new ValidationError(
      `The period overlaps with «${choque.name}». Two roadmaps of the same squad cannot share days.`
    );
  }
}

export async function createRoadmap(
  input: RoadmapFormInput,
  actorId: string | null
) {
  const data = toData(input);
  await assertNoOverlap(data);
  const roadmap = await prisma.roadmap.create({ data });
  await logActivity({
    actorId,
    action: "CREATE",
    entityType: "Roadmap",
    entityId: roadmap.id,
    newValue: roadmap.name,
  });
  return roadmap;
}

export async function updateRoadmap(
  id: string,
  input: RoadmapFormInput,
  actorId: string | null
) {
  const before = await prisma.roadmap.findFirst({ where: { id } });
  if (!before) throw new NotFoundError("The roadmap does not exist.");

  const after = await prisma.roadmap.update({
    where: { id },
    data: toData(input),
  });

  await logChanges({
    actorId,
    entityType: "Roadmap",
    entityId: id,
    before,
    after,
    fields: [...AUDIT_FIELDS],
  });
  return after;
}

export async function deleteRoadmap(id: string, actorId: string | null) {
  const before = await prisma.roadmap.findFirst({ where: { id } });
  if (!before) throw new NotFoundError("The roadmap does not exist.");

  // Eliminación lógica (la extensión de Prisma convierte delete en soft delete).
  await prisma.roadmap.delete({ where: { id } });

  await logActivity({
    actorId,
    action: "DELETE",
    entityType: "Roadmap",
    entityId: id,
    oldValue: before.name,
  });
}
