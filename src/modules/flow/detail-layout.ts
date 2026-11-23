/**
 * Dónde va cada nodo del grafo de detalle: de izquierda a derecha por olas de
 * dependencia, y de arriba abajo por fases, cada una su zona.
 *
 * Es el diagrama de red de siempre —PERT— con carriles: la columna dice cuándo
 * puede empezar algo, la zona dice de qué parte del proyecto es. Dentro de cada
 * celda los nodos se ordenan por el promedio de altura de sus predecesoras
 * (baricentro), que es lo que más cruces de flechas evita por lo que cuesta.
 *
 * Una ola con muchas tareas en una misma fase —un proyecto sin precedencias
 * tiene todas en la primera— se reparte en varias sub-columnas en vez de
 * apilarse en una torre.
 *
 * Aritmética simple y determinista: se puede calcular en el navegador.
 */
import type { MapNode, ProjectMap } from "./map";

export const NODE_W = 232;
export const NODE_H = 92;
const GAP_X = 72;
const INNER_GAP = 12;
const GAP_Y = 14;
const BAND_HEAD = 30;
const BAND_PAD = 14;
/** Más de esto en una celda y la ola se abre en sub-columnas. */
const ROWS_PER_SUBCOL = 5;
const MAX_SUBCOLS = 4;

export type DetailLayout = {
  width: number;
  height: number;
  bands: { id: string; name: string; y: number; h: number; done: number; total: number }[];
  columns: { x: number; w: number; wave: number }[];
  pos: Record<string, { x: number; y: number }>;
};

export function layoutDetail(map: ProjectMap): DetailLayout {
  const nodes = map.nodes;
  const waves = Math.max(1, map.waves);
  const cell = (lane: string, wave: number) => nodes.filter((n) => n.lane === lane && n.wave === wave);

  // Sub-columnas por ola, según su celda más cargada.
  const subcols = Array.from({ length: waves }, (_, w) => {
    const busiest = Math.max(1, ...map.lanes.map((l) => cell(l.id, w).length));
    return Math.min(MAX_SUBCOLS, Math.ceil(busiest / ROWS_PER_SUBCOL));
  });
  const columns: DetailLayout["columns"] = [];
  let x = GAP_X / 2;
  for (let w = 0; w < waves; w++) {
    const cw = subcols[w] * NODE_W + (subcols[w] - 1) * INNER_GAP;
    columns.push({ x, w: cw, wave: w });
    x += cw + GAP_X;
  }
  const width = x - GAP_X / 2;

  const preds = new Map<string, string[]>();
  for (const e of map.edges) preds.set(e.toId, [...(preds.get(e.toId) ?? []), e.fromId]);

  const pos: DetailLayout["pos"] = {};
  const bands: DetailLayout["bands"] = [];
  let y = 0;
  // Las olas se recorren en orden: el baricentro necesita a las predecesoras ya ubicadas.
  const placed = new Map<string, { lane: string; wave: number; nodes: MapNode[] }>();
  for (const lane of map.lanes) {
    for (let w = 0; w < waves; w++) placed.set(`${lane.id}:${w}`, { lane: lane.id, wave: w, nodes: cell(lane.id, w) });
  }

  // Primero el alto de cada zona, que depende sólo de cuántos nodos tiene.
  const bandTop = new Map<string, number>();
  for (const lane of map.lanes) {
    const rows = Math.max(
      1,
      ...Array.from({ length: waves }, (_, w) => Math.ceil(cell(lane.id, w).length / subcols[w]))
    );
    const h = BAND_HEAD + BAND_PAD + rows * NODE_H + (rows - 1) * GAP_Y + BAND_PAD;
    const laneNodes = nodes.filter((n) => n.lane === lane.id && n.state !== "cancelled");
    bands.push({
      id: lane.id,
      name: lane.name,
      y,
      h,
      done: laneNodes.filter((n) => n.state === "done").length,
      total: laneNodes.length,
    });
    bandTop.set(lane.id, y);
    y += h;
  }

  const STATE_RANK: Record<string, number> = { done: 0, review: 1, building: 2, blocked: 3, ready: 4, waiting: 5, cancelled: 6 };
  for (let w = 0; w < waves; w++) {
    for (const lane of map.lanes) {
      const list = placed.get(`${lane.id}:${w}`)!.nodes;
      const bary = (n: MapNode) => {
        const ys = (preds.get(n.id) ?? []).map((p) => pos[p]?.y).filter((v): v is number => v !== undefined);
        return ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : Number.POSITIVE_INFINITY;
      };
      const sorted = [...list].sort(
        (a, b) =>
          bary(a) - bary(b) ||
          STATE_RANK[a.state] - STATE_RANK[b.state] ||
          (a.code ?? a.title).localeCompare(b.code ?? b.title, undefined, { numeric: true })
      );
      const k = subcols[w];
      sorted.forEach((n, i) => {
        const col = i % k;
        const row = Math.floor(i / k);
        pos[n.id] = {
          x: columns[w].x + col * (NODE_W + INNER_GAP),
          y: bandTop.get(lane.id)! + BAND_HEAD + BAND_PAD + row * (NODE_H + GAP_Y),
        };
      });
    }
  }

  return { width, height: y, bands, columns, pos };
}
