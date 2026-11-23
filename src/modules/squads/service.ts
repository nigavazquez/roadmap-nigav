import "server-only";
import { prisma } from "@/lib/prisma";
import { logActivity, logChanges } from "@/lib/audit";
import { NotFoundError, ValidationError } from "@/lib/errors";
import type { SquadFormInput } from "./schema";

const AUDIT_FIELDS = ["name", "isActive", "capacityModel", "wipLimit"] as const;

function toData(input: SquadFormInput) {
  return {
    name: input.name,
    tribes: input.tribes,
    isActive: input.isActive,
    capacityModel: input.capacityModel,
    wipLimit: input.wipLimit,
  };
}

export async function createSquad(input: SquadFormInput, actorId: string | null) {
  const squad = await prisma.squad.create({ data: toData(input) });
  await logActivity({
    actorId,
    action: "CREATE",
    entityType: "Squad",
    entityId: squad.id,
    newValue: squad.name,
  });
  return squad;
}

export async function updateSquad(
  id: string,
  input: SquadFormInput,
  actorId: string | null
) {
  const before = await prisma.squad.findFirst({ where: { id } });
  if (!before) throw new NotFoundError("The squad does not exist.");

  const after = await prisma.squad.update({ where: { id }, data: toData(input) });

  await logChanges({
    actorId,
    entityType: "Squad",
    entityId: id,
    before,
    after,
    fields: [...AUDIT_FIELDS],
  });
  return after;
}

/**
 * Elimina un squad, **de verdad** si no hay nada colgando de él.
 *
 * Un squad es configuración: marcarlo como eliminado y guardarlo para siempre
 * no preserva ninguna historia, y sí estorba —la fila invisible seguía ocupando
 * el nombre—. Con dependientes no se borra en absoluto, que es la regla que ya
 * regía para los roadmaps y que acá se extiende a las personas asignadas.
 *
 * La auditoría se escribe antes de que la fila desaparezca. Sobrevive porque
 * `ActivityLog` guarda el tipo y el identificador como texto, sin clave foránea
 * a la entidad: queda registrado quién borró qué aunque ya no exista.
 */
export async function deleteSquad(id: string, actorId: string | null) {
  const before = await prisma.squad.findFirst({
    where: { id },
    include: { _count: { select: { roadmaps: true, members: true } } },
  });
  if (!before) throw new NotFoundError("The squad does not exist.");

  const { roadmaps, members } = before._count;
  if (roadmaps > 0 || members > 0) {
    const partes = [
      roadmaps > 0 && `${roadmaps} roadmap${roadmaps === 1 ? "" : "s"}`,
      members > 0 && `${members} persona${members === 1 ? "" : "s"}`,
    ].filter(Boolean);
    throw new ValidationError(
      `Cannot delete the squad: it has ${partes.join(" y ")} asignado${
        roadmaps + members === 1 ? "" : "s"
      }.`
    );
  }

  await logActivity({
    actorId,
    action: "DELETE",
    entityType: "Squad",
    entityId: id,
    oldValue: before.name,
  });

  // Borrado real: sin dependientes no hay historia que preservar, y una fila
  // marcada como eliminada seguiría ocupando el nombre para siempre.
  await prisma.$executeRawUnsafe('DELETE FROM "Squad" WHERE id = $1', id);
}
