/**
 * El orden propuesto de una ronda: en qué secuencia conviene atacar los pedidos
 * que quedaron adentro.
 *
 * Una planilla puede decir P1, P2 y P3, y de hecho lo dice. Lo que no puede
 * decir es cuál de los treinta y cinco P2 va primero, ni que uno de ellos
 * bloquea a otros tres. Eso es lo que esta función agrega.
 *
 * Propone, no decide: quien conduce la tribu reordena a mano, porque puede
 * saber algo que el grafo no. Lo único que el sistema hace en ese caso es
 * avisar.
 *
 * Edge-safe: función pura, sin Prisma ni `server-only`. Por eso se puede probar
 * con los pedidos reales del Q3 sin levantar una base.
 */

import { dependencyLayers, unblockedCounts } from "@/lib/graph";

/** Lo mínimo que hace falta saber de un pedido para ordenarlo. */
export interface RankableItem {
  id: string;
  /** Puntaje derivado de impacto y urgencia. `null` si nadie lo evaluó. */
  score: number | null;
  /** Si nombra un OKR o un KPI. Los que no, van al final de la cola. */
  hasImpact: boolean;
  /** Pedidos de los que depende, dentro de la misma ronda. */
  dependsOn: string[];
  /** Tribus de las que depende cuya ronda todavía no cerró. */
  blockedByOpenTribes: string[];
  /** Desempate estable: el pedido que entró antes va antes. */
  createdAt: Date;
}

export interface RankedItem {
  id: string;
  /** Puesto en la secuencia, arrancando en 1. */
  rank: number;
  /** Capa de dependencia: 0 es lo que no espera a nada. */
  layer: number;
  /** A cuántos pedidos habilita, contando los de rebote. */
  unblocks: number;
  /**
   * Por qué quedó donde quedó, para poder mostrarlo al lado del puesto. Un
   * orden que no se explica es un orden que se discute en cada reunión.
   */
  reasons: string[];
}

/**
 * Ordena los pedidos de una ronda.
 *
 * El criterio, en orden:
 *
 * 1. **Capa de dependencia.** Nada puede quedar por delante de aquello que lo
 *    bloquea. Es la única regla dura; las demás son desempates.
 * 2. **Impacto declarado.** Un pedido que no nombra ningún OKR ni KPI va detrás
 *    de los que sí, sin importar su puntaje: es la regla que el área pidió.
 * 3. **Puntaje.** El que ya conoce el negocio, de mayor a menor. Sin evaluar
 *    cuenta como el más bajo, porque no hay con qué compararlo.
 * 4. **Cuánto desbloquea.** Ante igual puntaje, primero el que habilita a otros.
 * 5. **Antigüedad.** Para que el orden sea estable entre dos corridas.
 *
 * La penalización por depender de una tribu que sigue abierta **no cambia el
 * puesto**: se informa. Bajar un pedido por algo que no depende de él castiga a
 * quien pidió bien.
 */
export function proposeRanking(items: RankableItem[]): RankedItem[] {
  const ids = new Set(items.map((i) => i.id));
  const graph = new Map(
    items.map((i) => [i.id, i.dependsOn.filter((d) => ids.has(d))] as const)
  );

  const layers = dependencyLayers(graph);
  const unblocks = unblockedCounts(graph);

  const ordered = [...items].sort((a, b) => {
    const la = layers.get(a.id) ?? 0;
    const lb = layers.get(b.id) ?? 0;
    if (la !== lb) return la - lb;

    if (a.hasImpact !== b.hasImpact) return a.hasImpact ? -1 : 1;

    const sa = a.score ?? 0;
    const sb = b.score ?? 0;
    if (sa !== sb) return sb - sa;

    const ua = unblocks.get(a.id) ?? 0;
    const ub = unblocks.get(b.id) ?? 0;
    if (ua !== ub) return ub - ua;

    return a.createdAt.getTime() - b.createdAt.getTime();
  });

  return ordered.map((item, index) => {
    const layer = layers.get(item.id) ?? 0;
    const unblocked = unblocks.get(item.id) ?? 0;
    const reasons: string[] = [];

    if (layer > 0) {
      reasons.push(
        `Waits for ${item.dependsOn.filter((d) => ids.has(d)).length} request(s) in this round`
      );
    }
    if (!item.hasImpact) reasons.push("No declared impact: goes last");
    if (item.score == null) reasons.push("Unrated: it has no score");
    if (unblocked > 0) reasons.push(`Unblocks ${unblocked} pedido(s)`);
    if (item.blockedByOpenTribes.length > 0) {
      reasons.push(
        `Depends on ${item.blockedByOpenTribes.join(", ")}, which has not closed yet`
      );
    }

    return { id: item.id, rank: index + 1, layer, unblocks: unblocked, reasons };
  });
}

/**
 * Si mover un pedido a un puesto lo pondría por delante de algo que lo bloquea.
 *
 * Devuelve los pedidos en conflicto para poder nombrarlos en el aviso. No
 * prohíbe: quien conduce confirma y sigue.
 */
export function blockersAhead(
  moved: RankableItem,
  targetRank: number,
  order: { id: string; rank: number }[]
): string[] {
  const rankById = new Map(order.map((o) => [o.id, o.rank]));
  return moved.dependsOn.filter((dep) => {
    const rank = rankById.get(dep);
    return rank !== undefined && rank >= targetRank;
  });
}
