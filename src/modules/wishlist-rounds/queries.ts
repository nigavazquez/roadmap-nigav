import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/**
 * Las rondas visibles, de la más reciente a la más vieja.
 *
 * `tribes` es el techo de alcance de quien pregunta, no un filtro que elija:
 * una lista vacía no devuelve nada, y `undefined` no acota. Es el mismo contrato
 * que usan las consultas de trabajo.
 */
export async function listRounds(filters: {
  tribes?: string[];
  tribe?: string;
  year?: number;
  openOnly?: boolean;
} = {}) {
  const where: Prisma.WishlistRoundWhereInput = {
    ...(filters.tribes ? { tribe: { in: filters.tribes } } : {}),
    ...(filters.tribe ? { tribe: filters.tribe } : {}),
    ...(filters.year ? { year: filters.year } : {}),
    ...(filters.openOnly ? { closedAt: null } : {}),
  };

  return prisma.wishlistRound.findMany({
    where,
    orderBy: [{ year: "desc" }, { quarter: "desc" }, { createdAt: "desc" }],
    include: {
      closedBy: { select: { id: true, name: true, email: true } },
      _count: { select: { items: true, reopens: true } },
    },
  });
}

export type RoundRow = Awaited<ReturnType<typeof listRounds>>[number];

/** Una ronda con su historial de reaperturas: todas, no sólo la última. */
export async function getRound(id: string) {
  return prisma.wishlistRound.findFirst({
    where: { id },
    include: {
      closedBy: { select: { id: true, name: true, email: true } },
      reopens: {
        orderBy: { createdAt: "desc" },
        include: { actor: { select: { id: true, name: true, email: true } } },
      },
      _count: { select: { items: true } },
    },
  });
}

/**
 * La ronda abierta de cada tribu del alcance, para saber dónde cae un pedido
 * nuevo y para poder decir qué tribus todavía no cerraron.
 */
export async function openRoundsByTribe(tribes?: string[]) {
  const rows = await prisma.wishlistRound.findMany({
    where: {
      closedAt: null,
      ...(tribes ? { tribe: { in: tribes } } : {}),
    },
    select: { id: true, tribe: true, year: true, quarter: true, status: true },
  });
  return new Map(rows.map((r) => [r.tribe, r]));
}

/**
 * Qué tribus tienen la carga todavía abierta.
 *
 * Lo usa la priorización: un pedido que depende de una tribu que no cerró está
 * comprometido antes de tiempo, y conviene decirlo mientras se ordena y no
 * cuando ya se prometió el trimestre.
 */
export async function tribesStillCapturing(): Promise<Set<string>> {
  const rows = await prisma.wishlistRound.findMany({
    where: { closedAt: null },
    select: { tribe: true },
  });
  return new Set(rows.map((r) => r.tribe));
}

/**
 * Las tribus que alcanza un conjunto de squads.
 *
 * El alcance de una persona se declara en squads, pero la demanda se pide a una
 * **tribu**, y una tribu son varios squads. `undefined` significa sin límite: es
 * el caso de la administración, y se propaga tal cual para que las consultas de
 * abajo no lo confundan con "ninguna".
 */
export async function tribesOfSquads(
  squadIds: string[] | undefined
): Promise<string[] | undefined> {
  if (squadIds === undefined) return undefined;
  if (squadIds.length === 0) return [];

  const squads = await prisma.squad.findMany({
    where: { id: { in: squadIds } },
    select: { tribes: true },
  });
  return [...new Set(squads.flatMap((s) => s.tribes))];
}
