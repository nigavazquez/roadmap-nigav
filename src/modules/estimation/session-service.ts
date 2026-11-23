import "server-only";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/audit";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { estimationGapNeedsReason } from "@/lib/business";

/**
 * La sesión donde el equipo valida el desglose y lo estima en horas.
 *
 * Hoy las tareas se cargan a mano. Cuando el agente exista, va a llenar las
 * mismas `ProposedTask` con sus horas propuestas, y la sesión no cambia: por eso
 * el desglose vive en su propia tabla desde el principio y no dentro del pedido.
 *
 * No exige que la ronda esté cerrada. Cerrar vuelve inmutable la ronda entera,
 * y nadie debería cerrarla sólo para poder estimar un pedido.
 */

/** La sesión abierta o revelada de un pedido, si la hay. */
export async function currentSession(itemId: string) {
  return prisma.estimationSession.findFirst({
    where: { itemId, status: { not: "CLOSED" } },
    orderBy: { createdAt: "desc" },
  });
}

export async function openSession(
  itemId: string,
  method: "POKER" | "CONVENTIONAL",
  actorId: string | null
) {
  const item = await prisma.wishlistItem.findFirst({
    where: { id: itemId },
    select: { id: true, code: true, disposition: true },
  });
  if (!item) throw new NotFoundError("The request does not exist.");
  if (item.disposition) {
    throw new ValidationError(
      "The request has a decision on it: there is nothing to estimate."
    );
  }

  const abierta = await currentSession(itemId);
  if (abierta) return abierta;

  const session = await prisma.estimationSession.create({
    data: { itemId, method, facilitatorId: actorId },
  });

  await logActivity({
    actorId,
    action: "CREATE",
    entityType: "EstimationSession",
    entityId: session.id,
    newValue: `${item.code} · ${method}`,
  });
  return session;
}

/**
 * Agrega una tarea propuesta.
 *
 * `parentId` la convierte en subtarea. Un solo nivel, igual que en el trabajo
 * real: una subtarea de una subtarea es un proyecto disfrazado.
 */
export async function addProposedTask(
  itemId: string,
  input: { title: string; description?: string | null; parentId?: string | null },
  actorId: string | null
) {
  const item = await prisma.wishlistItem.findFirst({
    where: { id: itemId },
    select: { id: true },
  });
  if (!item) throw new NotFoundError("The request does not exist.");

  if (input.parentId) {
    const padre = await prisma.proposedTask.findFirst({
      where: { id: input.parentId },
      select: { parentId: true },
    });
    if (!padre) throw new ValidationError("The parent task does not exist.");
    if (padre.parentId) {
      throw new ValidationError(
        "A subtask cannot hang from another subtask: a single level."
      );
    }
  }

  const ultimo = await prisma.proposedTask.findFirst({
    where: { itemId, parentId: input.parentId ?? null },
    orderBy: { orderIndex: "desc" },
    select: { orderIndex: true },
  });

  const task = await prisma.proposedTask.create({
    data: {
      itemId,
      parentId: input.parentId ?? null,
      title: input.title,
      description: input.description ?? null,
      orderIndex: (ultimo?.orderIndex ?? -1) + 1,
    },
  });

  await logActivity({
    actorId,
    action: "CREATE",
    entityType: "ProposedTask",
    entityId: task.id,
    newValue: task.title,
  });
  return task;
}

export async function removeProposedTask(id: string, actorId: string | null) {
  const task = await prisma.proposedTask.findFirst({
    where: { id },
    select: { id: true, title: true, estimate: { select: { id: true } } },
  });
  if (!task) throw new NotFoundError("The proposed task does not exist.");
  if (task.estimate) {
    throw new ValidationError(
      "The task already has an agreed estimate: it is not deleted, it is corrected."
    );
  }

  await prisma.proposedTask.delete({ where: { id } });

  await logActivity({
    actorId,
    action: "DELETE",
    entityType: "ProposedTask",
    entityId: id,
    oldValue: task.title,
  });
}

/**
 * Registra el voto de una persona sobre una tarea.
 *
 * Votar de nuevo corrige, no acumula: la unicidad está en la base y acá se
 * resuelve con un `upsert` para que reconsiderar sea barato, que es justamente
 * lo que una sesión de estimación busca.
 */
export async function castVote(
  sessionId: string,
  proposedTaskId: string,
  userId: string,
  hours: number
) {
  if (!(hours > 0)) {
    throw new ValidationError("Hours have to be greater than zero.");
  }

  const session = await prisma.estimationSession.findFirst({
    where: { id: sessionId },
    select: { id: true, status: true },
  });
  if (!session) throw new NotFoundError("The session does not exist.");
  if (session.status === "CLOSED") {
    throw new ValidationError("The session is closed.");
  }

  return prisma.estimationVote.upsert({
    where: {
      sessionId_proposedTaskId_userId: { sessionId, proposedTaskId, userId },
    },
    create: { sessionId, proposedTaskId, userId, hours },
    update: { hours },
  });
}

/**
 * Da vuelta las cartas.
 *
 * Es el único momento en que los votos ajenos —y la propuesta del agente, cuando
 * exista— se sirven al cliente. Antes de acá no salen de la base: si salieran, la
 * sesión mediría qué tan convincente fue el primero que habló.
 */
export async function revealSession(sessionId: string, actorId: string | null) {
  const session = await prisma.estimationSession.findFirst({
    where: { id: sessionId },
  });
  if (!session) throw new NotFoundError("The session does not exist.");
  if (session.status !== "OPEN") {
    throw new ValidationError("The session was already revealed.");
  }

  const votos = await prisma.estimationVote.count({ where: { sessionId } });
  if (votos === 0) {
    throw new ValidationError("Nobody has voted yet: there is nothing to reveal.");
  }

  const after = await prisma.estimationSession.update({
    where: { id: sessionId },
    data: { status: "REVEALED", revealedAt: new Date() },
  });

  await logActivity({
    actorId,
    action: "STATUS_CHANGE",
    entityType: "EstimationSession",
    entityId: sessionId,
    field: "status",
    oldValue: "OPEN",
    newValue: "REVEALED",
  });
  return after;
}

export interface AgreedInput {
  proposedTaskId: string;
  agreedHours: number;
  gapReason?: string | null;
}

/**
 * Cierra la sesión guardando lo acordado.
 *
 * El número que queda es el del equipo. El del agente se congela al lado para
 * poder medir, con el tiempo, dónde se equivoca sistemáticamente — y cuando la
 * brecha entre los dos es grande, hay que escribir por qué.
 */
export async function closeSession(
  sessionId: string,
  agreed: AgreedInput[],
  actorId: string | null
) {
  const session = await prisma.estimationSession.findFirst({
    where: { id: sessionId },
    select: { id: true, itemId: true, status: true },
  });
  if (!session) throw new NotFoundError("The session does not exist.");
  if (session.status === "CLOSED") {
    throw new ValidationError("The session is already closed.");
  }
  if (session.status !== "REVEALED") {
    throw new ValidationError(
      "The votes have to be revealed before closing: closing without seeing what the team voted is deciding for everyone."
    );
  }

  const tareas = await prisma.proposedTask.findMany({
    where: { itemId: session.itemId },
    select: { id: true, title: true, agentHours: true },
  });
  const porId = new Map(tareas.map((t) => [t.id, t]));

  for (const a of agreed) {
    const tarea = porId.get(a.proposedTaskId);
    if (!tarea) {
      throw new ValidationError("One of the tasks does not belong to this request.");
    }
    if (!(a.agreedHours > 0)) {
      throw new ValidationError(
        `«${tarea.title}» needs hours greater than zero.`
      );
    }
    const propuestas = tarea.agentHours ? Number(tarea.agentHours) : null;
    if (
      estimationGapNeedsReason(a.agreedHours, propuestas) &&
      !a.gapReason?.trim()
    ) {
      throw new ValidationError(
        `«${tarea.title}» is far from what was proposed (${propuestas} h): say why.`
      );
    }
  }

  await prisma.$transaction([
    ...agreed.map((a) =>
      prisma.taskEstimate.upsert({
        where: { proposedTaskId: a.proposedTaskId },
        create: {
          proposedTaskId: a.proposedTaskId,
          agreedHours: a.agreedHours,
          agentHours: porId.get(a.proposedTaskId)?.agentHours ?? null,
          gapReason: a.gapReason?.trim() || null,
        },
        update: {
          agreedHours: a.agreedHours,
          gapReason: a.gapReason?.trim() || null,
        },
      })
    ),
    prisma.estimationSession.update({
      where: { id: sessionId },
      data: { status: "CLOSED", closedAt: new Date() },
    }),
  ]);

  await logActivity({
    actorId,
    action: "STATUS_CHANGE",
    entityType: "EstimationSession",
    entityId: sessionId,
    field: "status",
    newValue: `CLOSED · ${agreed.length} tasks estimated`,
  });
}
