import "server-only";
import { prisma } from "@/lib/prisma";

/**
 * El tablero de una sesión de estimación, ya recortado según quién mira.
 *
 * **La reserva se aplica acá, no en la interfaz.** Antes de revelar, ni los
 * votos ajenos ni las horas que propuso el agente salen de esta función: si
 * salieran, alcanzaría con mirar la respuesta del servidor para saltearse la
 * regla, y la sesión pasaría a medir qué tan convincente fue el primero que
 * habló en vez de qué cree el equipo.
 */
export async function getSessionBoard(itemId: string, viewerId: string) {
  const item = await prisma.wishlistItem.findFirst({
    where: { id: itemId },
    include: {
      round: {
        select: { id: true, tribe: true, year: true, quarter: true, closedAt: true },
      },
    },
  });
  if (!item) return null;

  const session = await prisma.estimationSession.findFirst({
    where: { itemId },
    orderBy: { createdAt: "desc" },
    include: {
      facilitator: { select: { id: true, name: true, email: true } },
    },
  });

  const tasks = await prisma.proposedTask.findMany({
    where: { itemId },
    orderBy: [{ parentId: "asc" }, { orderIndex: "asc" }],
    include: {
      estimate: true,
      votes: {
        where: session ? { sessionId: session.id } : { sessionId: "" },
        include: { user: { select: { id: true, name: true, email: true } } },
      },
    },
  });

  const revelada = session?.status !== "OPEN";

  return {
    item,
    session,
    revelada,
    tasks: tasks.map((t) => {
      const mio = t.votes.find((v) => v.userId === viewerId);
      return {
        id: t.id,
        parentId: t.parentId,
        title: t.title,
        description: t.description,
        rationale: revelada ? t.rationale : null,
        /** Sólo después de revelar. Antes es el ancla que arruina la sesión. */
        agentHours: revelada && t.agentHours ? Number(t.agentHours) : null,
        sourceRefs: revelada ? t.sourceRefs : null,
        miVoto: mio ? Number(mio.hours) : null,
        /** Quiénes votaron. El cuánto, sólo si ya se reveló. */
        votos: t.votes.map((v) => ({
          userId: v.userId,
          quien: v.user.name ?? v.user.email,
          hours: revelada ? Number(v.hours) : null,
        })),
        acordado: t.estimate ? Number(t.estimate.agreedHours) : null,
        gapReason: t.estimate?.gapReason ?? null,
      };
    }),
  };
}

export type SessionBoard = NonNullable<
  Awaited<ReturnType<typeof getSessionBoard>>
>;
export type BoardTask = SessionBoard["tasks"][number];

/**
 * Sugerencia de consenso: la mediana de lo votado.
 *
 * Mediana y no promedio a propósito: en una sesión de estimación lo normal es
 * que haya un voto muy alto —quien vio el problema de cerca— y el promedio lo
 * arrastra todo. La mediana dice dónde está el equipo.
 */
export function medianOf(values: number[]): number | null {
  if (values.length === 0) return null;
  const ordenados = [...values].sort((a, b) => a - b);
  const medio = Math.floor(ordenados.length / 2);
  return ordenados.length % 2 === 1
    ? ordenados[medio]
    : (ordenados[medio - 1] + ordenados[medio]) / 2;
}
