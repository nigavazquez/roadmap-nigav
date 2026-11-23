import "server-only";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/audit";
import { NotFoundError, ValidationError } from "@/lib/errors";
import type { CapacityFormInput } from "./schema";

/**
 * Crea o actualiza la capacidad de una persona en un sprint. Es un upsert
 * porque no tiene sentido tener dos filas para la misma persona y período:
 * la clave natural es (sprint, persona).
 *
 * `squadIds` es el alcance del squad activo (`null` = sin squad puntual). La
 * persona tiene que pertenecer a él: el formulario sólo ofrece a los del squad,
 * pero la regla se cumple acá para que ningún llamador pueda repartir horas de
 * un squad entre gente ajena.
 */
export async function setCapacity(
  input: CapacityFormInput,
  actorId: string | null,
  squadIds: string[] | null
) {
  const person = await prisma.user.findFirst({
    where: { id: input.userId, isActive: true },
    select: { squadId: true },
  });
  if (!person) throw new ValidationError("That person does not exist or is inactive.");
  if (squadIds && !(person.squadId && squadIds.includes(person.squadId))) {
    throw new ValidationError("That person is not in the active squad.");
  }

  // El KTLO sólo se escribe si vino: ausente es "no lo toques".
  const ktlo = {
    ...(input.ktloPlannedHours !== undefined ? { ktloPlannedHours: input.ktloPlannedHours } : {}),
    ...(input.ktloActualHours !== undefined ? { ktloActualHours: input.ktloActualHours } : {}),
  };
  const row = await prisma.sprintCapacity.upsert({
    where: { sprintId_userId: { sprintId: input.sprintId, userId: input.userId } },
    update: { availableHours: input.availableHours, notes: input.notes ?? null, ...ktlo },
    create: {
      sprintId: input.sprintId,
      userId: input.userId,
      availableHours: input.availableHours,
      notes: input.notes ?? null,
      ...ktlo,
    },
  });

  await logActivity({
    actorId,
    action: "UPDATE",
    entityType: "SprintCapacity",
    entityId: row.id,
    field: "availableHours",
    newValue: String(input.availableHours),
  });
  for (const field of ["ktloPlannedHours", "ktloActualHours"] as const) {
    if (input[field] === undefined) continue;
    await logActivity({
      actorId,
      action: "UPDATE",
      entityType: "SprintCapacity",
      entityId: row.id,
      field,
      newValue: input[field] == null ? null : String(input[field]),
    });
  }
  return row;
}

export async function removeCapacity(id: string, actorId: string | null) {
  const before = await prisma.sprintCapacity.findFirst({ where: { id } });
  if (!before) throw new NotFoundError("The capacity entry does not exist.");
  await prisma.sprintCapacity.delete({ where: { id } });
  await logActivity({
    actorId,
    action: "DELETE",
    entityType: "SprintCapacity",
    entityId: id,
    oldValue: String(before.availableHours),
  });
}
