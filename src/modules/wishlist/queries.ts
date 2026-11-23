import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hasDeclaredImpact } from "@/lib/business";
import { proposeRanking, type RankableItem } from "@/lib/demand-ranking";
import { findDuplicates } from "@/lib/similarity";
import { tribesStillCapturing } from "@/modules/wishlist-rounds/queries";
import type { DemandPriorityName } from "@/config/demand";

/** Situación derivada, para filtrar por ella sin tener una columna de estado. */
export type StageFilter = "UNEVALUATED" | "EVALUATED" | "RANKED" | "DISPOSED";

/**
 * Traduce la situación derivada a condiciones sobre las columnas que la
 * determinan. Es el precio de no guardar el estado, y es un precio que se paga
 * una vez acá en lugar de arrastrar una columna que se desincroniza.
 *
 * Las cuatro son excluyentes entre sí: un pedido cae en una y sólo una. En el
 * embudo anterior no lo eran —uno priorizado sin evaluar contaba dos veces— y
 * las pastillas de la vista sumaban más que el total.
 */
function stageWhere(stage?: StageFilter): Prisma.WishlistItemWhereInput {
  switch (stage) {
    case "UNEVALUATED":
      return {
        disposition: null,
        rank: null,
        OR: [{ impact: null }, { urgency: null }],
      };
    case "EVALUATED":
      return {
        disposition: null,
        rank: null,
        impact: { not: null },
        urgency: { not: null },
      };
    case "RANKED":
      return { disposition: null, rank: { not: null } };
    case "DISPOSED":
      return { disposition: { not: null } };
    default:
      return {};
  }
}

export interface WishlistFilters {
  roundId?: string;
  /**
   * Techo de alcance: las tribus que puede ver quien pregunta. Distinto de
   * `tribe`, que es un filtro que elige. Una lista vacía no devuelve nada.
   */
  tribes?: string[];
  tribe?: string;
  priority?: DemandPriorityName;
  stage?: StageFilter;
  page?: number;
  pageSize?: number;
}

const INCLUDE = {
  round: { select: { id: true, tribe: true, year: true, quarter: true, status: true, closedAt: true } },
  requestedBy: { select: { id: true, name: true, email: true } },
  owner: { select: { id: true, name: true, email: true } },
  duplicateOf: { select: { id: true, code: true, title: true } },
  dependsOn: {
    include: {
      dependsOn: { select: { id: true, code: true, title: true, rank: true } },
    },
  },
  /*
    La última sesión de estimación, sólo para saber si hay una en curso.

    Va en el listado y no en una consulta aparte porque lo que se decide con
    esto es qué se dibuja en cada renglón, y pedirlo después sería una consulta
    por fila. `take: 1` con el mismo orden que usa el tablero
    (`getSessionBoard`): si las dos eligieran distinta sesión, el renglón
    ofrecería entrar a una y el tablero abriría otra.
  */
  sessions: {
    select: { status: true },
    orderBy: { createdAt: "desc" },
    take: 1,
  },
} satisfies Prisma.WishlistItemInclude;

/**
 * Listado paginado. Nace acotado a propósito: con ciento treinta pedidos y
 * filtros, traer todo para filtrar en memoria es el problema que este
 * repositorio ya tiene en otras vistas.
 *
 * El techo de alcance y el filtro elegido se combinan **intersecándolos**, no
 * pisándose: pedir una tribu fuera del alcance devuelve vacío, no la tribu.
 */
export async function listWishlistPaged(filters: WishlistFilters = {}) {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 30));

  const scoped =
    filters.tribes && filters.tribe
      ? filters.tribes.includes(filters.tribe)
        ? [filters.tribe]
        : []
      : (filters.tribe ? [filters.tribe] : filters.tribes);

  const where: Prisma.WishlistItemWhereInput = {
    ...stageWhere(filters.stage),
    ...(filters.roundId ? { roundId: filters.roundId } : {}),
    ...(scoped ? { tribe: { in: scoped } } : {}),
    ...(filters.priority ? { priority: filters.priority } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.wishlistItem.findMany({
      where,
      // Lo ordenado primero, en su orden; después lo de mayor puntaje; los sin
      // evaluar al final, que es donde están mientras nadie los mire.
      orderBy: [
        { rank: { sort: "asc", nulls: "last" } },
        { score: { sort: "desc", nulls: "last" } },
        { createdAt: "asc" },
      ],
      include: INCLUDE,
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.wishlistItem.count({ where }),
  ]);

  return { items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
}

export type WishlistRow = Awaited<
  ReturnType<typeof listWishlistPaged>
>["items"][number];

export async function getWishlistItem(id: string) {
  return prisma.wishlistItem.findFirst({ where: { id }, include: INCLUDE });
}

/** Conteos por situación derivada, para las pastillas de filtro de la vista. */
export async function wishlistStageCounts(base: { roundId?: string } = {}) {
  const scope: Prisma.WishlistItemWhereInput = base.roundId
    ? { roundId: base.roundId }
    : {};
  const stages: StageFilter[] = [
    "UNEVALUATED",
    "EVALUATED",
    "RANKED",
    "DISPOSED",
  ];
  const counts = await Promise.all(
    stages.map((s) =>
      prisma.wishlistItem.count({ where: { ...scope, ...stageWhere(s) } })
    )
  );
  return Object.fromEntries(stages.map((s, i) => [s, counts[i]])) as Record<
    StageFilter,
    number
  >;
}

/**
 * El orden propuesto para una ronda cerrada.
 *
 * Los pedidos con decisión tomada quedan afuera: ordenar un descarte es ordenar
 * algo que nadie va a hacer.
 */
export async function proposedRanking(roundId: string) {
  const [items, abiertas] = await Promise.all([
    prisma.wishlistItem.findMany({
      where: { roundId, disposition: null },
      include: { dependsOn: { select: { dependsOnId: true } } },
    }),
    tribesStillCapturing(),
  ]);

  const rankable: RankableItem[] = items.map((i) => ({
    id: i.id,
    score: i.score,
    hasImpact: hasDeclaredImpact(i),
    dependsOn: i.dependsOn.map((d) => d.dependsOnId),
    blockedByOpenTribes: i.dependsOnTribes.filter(
      (t) => t !== i.tribe && abiertas.has(t)
    ),
    createdAt: i.createdAt,
  }));

  const ranked = proposeRanking(rankable);
  const byId = new Map(items.map((i) => [i.id, i]));
  return ranked.map((r) => ({ ...r, item: byId.get(r.id)! }));
}

/**
 * Pedidos de esta ronda que esperan a una tribu cuya carga sigue abierta.
 *
 * Es la pregunta que la planilla no contestaba: en el Q3 real, veinte de los
 * cincuenta y dos pedidos priorizados dependían de otra tribu, y eso recién se
 * descubría cuando el trimestre ya estaba comprometido.
 */
export async function crossTribeRisks(roundId: string) {
  const [items, abiertas] = await Promise.all([
    prisma.wishlistItem.findMany({
      where: { roundId, disposition: null },
      select: {
        id: true,
        code: true,
        title: true,
        tribe: true,
        rank: true,
        dependsOnTribes: true,
      },
    }),
    tribesStillCapturing(),
  ]);

  return items
    .map((i) => ({
      ...i,
      esperando: i.dependsOnTribes.filter(
        (t) => t !== i.tribe && abiertas.has(t)
      ),
    }))
    .filter((i) => i.esperando.length > 0)
    .sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity));
}

/**
 * Pedidos parecidos a uno que se está por cargar, dentro de la ronda abierta de
 * esa tribu.
 *
 * La comparación es **dentro de la tribu** a propósito: el mismo problema pedido
 * a dos tribus son dos trabajos distintos, y ofrecerlos como duplicado haría que
 * el aviso se confirme sin leerlo.
 */
export async function similarInTribe(
  tribe: string,
  candidate: { title: string; problem?: string | null }
) {
  const existentes = await prisma.wishlistItem.findMany({
    where: { tribe, round: { closedAt: null }, disposition: null },
    select: { id: true, code: true, title: true, problem: true },
  });

  return findDuplicates(candidate, existentes, (i) => i).map((c) => ({
    id: c.item.id,
    code: c.item.code,
    title: c.item.title,
    score: Number(c.score.toFixed(2)),
  }));
}

/** Candidatos para marcar un duplicado: otros pedidos de la misma ronda. */
export async function duplicateCandidates(roundId: string, exceptId: string) {
  return prisma.wishlistItem.findMany({
    where: { roundId, id: { not: exceptId }, disposition: null },
    select: { id: true, code: true, title: true },
    orderBy: { code: "asc" },
    take: 200,
  });
}
