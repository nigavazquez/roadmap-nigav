import "server-only";
import { prisma } from "@/lib/prisma";
import { logActivity, logChanges } from "@/lib/audit";
import { NotFoundError, ValidationError } from "@/lib/errors";
import type { QuarterName } from "@/config/enums";
import type { OpenRoundInput, ReopenRoundInput } from "./schema";

const AUDIT_FIELDS = ["status", "closedAt", "closedById"] as const;

/**
 * El candado de la ronda.
 *
 * `closedAt` escrito significa que los pedidos de esa ronda no se tocan. No hay
 * tabla de transiciones permitidas: en este repositorio no existe ninguna, y la
 * forma que sí existe —`ProcessTemplate.retiredAt`, un campo que se escribe una
 * vez y cuya sola presencia cambia lo que se puede hacer— alcanza para esto.
 *
 * Se exporta porque la llaman los servicios de pedido: el candado tiene que
 * valer para toda escritura, no sólo para las que pasan por acá.
 */
export async function assertCaptureOpen(roundId: string): Promise<void> {
  const round = await prisma.wishlistRound.findFirst({
    where: { id: roundId },
    select: { closedAt: true, tribe: true },
  });
  if (!round) throw new NotFoundError("The round does not exist.");
  if (round.closedAt) {
    throw new ValidationError(
      `Intake for ${round.tribe} is closed. To change anything the round has to be reopened, and that asks for a reason.`
    );
  }
}

/** La ronda sin cerrar de una tribu, si la hay. */
export async function openRoundOf(tribe: string) {
  return prisma.wishlistRound.findFirst({
    where: { tribe, closedAt: null },
    orderBy: { createdAt: "desc" },
  });
}

/**
 * Abre la ronda de una tribu.
 *
 * Una tribu tiene a lo sumo una ronda sin cerrar. La restricción también está en
 * la base como índice único parcial; acá está para poder decir **cuál** es la
 * que ya está abierta en vez de devolver un choque de clave.
 */
export async function openRound(input: OpenRoundInput, actorId: string | null) {
  const abierta = await openRoundOf(input.tribe);
  if (abierta) {
    throw new ValidationError(
      `${input.tribe} already has round ${abierta.quarter} ${abierta.year} open. Close it before opening another.`
    );
  }

  const round = await prisma.wishlistRound.create({
    data: {
      tribe: input.tribe,
      year: input.year,
      quarter: input.quarter as QuarterName,
    },
  });

  await logActivity({
    actorId,
    action: "CREATE",
    entityType: "WishlistRound",
    entityId: round.id,
    newValue: `${round.tribe} ${round.quarter} ${round.year}`,
  });
  return round;
}

/**
 * Cierra la carga: sella la fecha y pasa la ronda a priorización.
 *
 * Cerrar dos veces no es un error que valga la pena tirar —el estado final es el
 * mismo— pero sí se rechaza, porque cerrar es un acto con testigo: si alguien lo
 * intenta sobre una ronda ya cerrada, o está mirando una pantalla vieja o cree
 * que está cerrando otra cosa.
 */
export async function closeRound(id: string, actorId: string | null) {
  const before = await prisma.wishlistRound.findFirst({ where: { id } });
  if (!before) throw new NotFoundError("The round does not exist.");
  if (before.closedAt) {
    throw new ValidationError("This round is already closed.");
  }

  const after = await prisma.wishlistRound.update({
    where: { id },
    data: {
      closedAt: new Date(),
      closedById: actorId,
      status: "PRIORITIZING",
    },
  });

  await logChanges({
    actorId,
    entityType: "WishlistRound",
    entityId: id,
    before,
    after,
    fields: [...AUDIT_FIELDS],
  });
  return after;
}

/**
 * Reabre una ronda cerrada, con su motivo.
 *
 * El motivo se guarda en su propia fila **y** se audita. Duplicado a propósito:
 * la fila contesta "cuántas veces y por qué se reabrió esta ronda" sin tener que
 * reconstruirlo del registro de actividad, y la auditoría lo pone en la misma
 * línea de tiempo que todo lo demás.
 *
 * Es la misma forma que tiene bloquear una tarea, que persiste el motivo en el
 * `Blocker` y además lo registra.
 */
export async function reopenRound(
  id: string,
  input: ReopenRoundInput,
  actorId: string | null
) {
  const before = await prisma.wishlistRound.findFirst({ where: { id } });
  if (!before) throw new NotFoundError("The round does not exist.");
  if (!before.closedAt) {
    throw new ValidationError("This round is not closed: there is nothing to reopen.");
  }

  const otra = await openRoundOf(before.tribe);
  if (otra) {
    throw new ValidationError(
      `Cannot reopen: ${before.tribe} already has round ${otra.quarter} ${otra.year} open.`
    );
  }

  const [after] = await prisma.$transaction([
    prisma.wishlistRound.update({
      where: { id },
      data: { closedAt: null, closedById: null, status: "CAPTURING" },
    }),
    prisma.wishlistRoundReopen.create({
      data: { roundId: id, reason: input.reason, actorId },
    }),
  ]);

  await logChanges({
    actorId,
    entityType: "WishlistRound",
    entityId: id,
    before,
    after,
    fields: [...AUDIT_FIELDS],
  });
  await logActivity({
    actorId,
    action: "UPDATE",
    entityType: "WishlistRound",
    entityId: id,
    field: "reopenReason",
    newValue: input.reason,
  });
  return after;
}

/**
 * Mueve la ronda a la etapa siguiente sin reabrirla.
 *
 * Priorizar y estimar no tocan el candado: los pedidos siguen inmutables. Lo
 * único que cambia es qué pantalla tiene sentido mostrar.
 */
export async function advanceRound(
  id: string,
  to: "ESTIMATING" | "CLOSED",
  actorId: string | null
) {
  const before = await prisma.wishlistRound.findFirst({ where: { id } });
  if (!before) throw new NotFoundError("The round does not exist.");
  if (!before.closedAt) {
    throw new ValidationError(
      "Intake is still open. Close it before advancing the round."
    );
  }

  const after = await prisma.wishlistRound.update({
    where: { id },
    data: { status: to },
  });

  await logChanges({
    actorId,
    entityType: "WishlistRound",
    entityId: id,
    before,
    after,
    fields: [...AUDIT_FIELDS],
  });
  return after;
}

export async function deleteRound(id: string, actorId: string | null) {
  const before = await prisma.wishlistRound.findFirst({
    where: { id },
    include: { _count: { select: { items: true } } },
  });
  if (!before) throw new NotFoundError("The round does not exist.");
  if (before._count.items > 0) {
    throw new ValidationError(
      "The round has requests in it. Discard or move them before deleting it."
    );
  }

  await prisma.wishlistRound.delete({ where: { id } }); // borrado lógico

  await logActivity({
    actorId,
    action: "DELETE",
    entityType: "WishlistRound",
    entityId: id,
    oldValue: `${before.tribe} ${before.quarter} ${before.year}`,
  });
}
