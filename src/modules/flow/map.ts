/**
 * El proyecto como mapa: sus tareas son nodos, sus precedencias son aristas, y
 * encima de cada nodo va dónde está el trabajo —hecho, un agente construyendo,
 * esperando a una persona, trabado—.
 *
 * Lo que este mapa agrega sobre el tablero es la **frontera**: las tareas cuyas
 * predecesoras ya cerraron y que nadie tomó. En un equipo que trabaja con
 * agentes es la capacidad ociosa, porque arrancar una sesión cuesta minutos: si
 * hay cinco tareas listas y dos agentes construyendo, el límite no está en los
 * agentes.
 *
 * Columnas por olas de dependencia —dos tareas en la misma ola se pueden hacer
 * a la vez— y carriles por fase. Sin precedencias cargadas todo cae en la
 * primera ola, y el mapa sigue diciendo lo que el dato sostiene: la estructura
 * y el estado, sin inventar un orden.
 *
 * Edge-safe: sin Prisma ni `server-only`.
 */
import { dependencyLayers } from "@/lib/graph";

export type MapTaskInput = {
  id: string;
  code: string | null;
  title: string;
  status: string;
  phaseId: string | null;
  parentId: string | null;
  owner: { id: string; name: string } | null;
  /** Entradas de la bitácora del agente. */
  agentNotes: number;
  /** Último rastro: la última nota o el último cambio. */
  lastTrace: number;
  /** Vencimiento, si lo tiene. */
  dueOn: number | null;
  /** Lo que sigue sólo hace falta en el detalle; el portafolio no lo trae. */
  startOn?: number | null;
  estimatedHours?: number | null;
  /** Veces que volvió de revisión a construcción. */
  rework?: number;
  /** La última entrada de la bitácora del agente. */
  lastNote?: { at: number; text: string } | null;
};

export type MapPhaseInput = { id: string; name: string; order: number };

/** `fromId` precede a `toId`. */
export type MapRelationInput = { fromId: string; toId: string };

export type NodeState =
  | "done"
  | "building"
  | "review"
  | "blocked"
  | "ready"
  | "waiting"
  | "cancelled";

export type MapNode = {
  id: string;
  code: string | null;
  title: string;
  /** La tarea madre, si es una subtarea: da contexto al título. */
  parentTitle: string | null;
  state: NodeState;
  wave: number;
  lane: string;
  owner: { id: string; name: string } | null;
  agentic: boolean;
  stalled: boolean;
  /** Abierta y con el vencimiento ya pasado. */
  overdue: boolean;
  /** Vencimiento, si lo tiene. */
  dueOn: number | null;
  /** Predecesoras sin cerrar: lo que la separa de la frontera. */
  pendingDeps: number;
  /** A cuántas tareas habilita al cerrar, directa o indirectamente. */
  unlocks: number;
  /** Está en la cadena más larga de lo que falta. */
  critical: boolean;
  /** Días de trabajo que le quedan: cero si cerró. */
  durationDays: number;
  /** Sin horas estimadas ni fechas: se asumió un día. */
  assumedDuration: boolean;
  /** Cuánto puede correrse sin mover el final del proyecto. `null` si cerró. */
  slackDays: number | null;
  rework: number;
  lastNote: { at: number; text: string } | null;
};

export type MapEdge = {
  fromId: string;
  toId: string;
  /** `open`: la predecesora falta; `met`: ya cerró; `violated`: la sucesora arrancó igual. */
  kind: "open" | "met" | "violated";
};

export type MapSummary = Record<NodeState, number> & {
  total: number;
  /** Cerradas sobre lo que cuenta: lo cancelado no suma ni resta. */
  progress: number;
  /** Olas que quedan en la cadena más larga de lo abierto. */
  remainingWaves: number;
  /** Días de trabajo que quedan en el camino crítico, aunque sobren agentes. */
  criticalDays: number;
  /** Tareas abiertas cuya duración se asumió por falta de estimación. */
  assumedDurations: number;
  /**
   * La tarea crítica que explica más de la mitad del camino, si la hay. Casi
   * siempre es una estimación mal cargada —4.024 horas para algo planificado en
   * tres días—, y un camino crítico de 500 días por un tipeo no se ve a simple vista.
   */
  dominant: { id: string; code: string | null; days: number } | null;
  agentsBuilding: number;
  stalled: number;
  overdue: number;
};

export type ProjectMap = {
  lanes: { id: string; name: string }[];
  waves: number;
  nodes: MapNode[];
  edges: MapEdge[];
  summary: MapSummary;
};

const DAY_MS = 24 * 3_600_000;
export const STALL_MS = 2 * DAY_MS;
const NO_PHASE = "__sin-fase__";

const CLOSED = new Set(["COMPLETED", "CANCELLED"]);
/**
 * Lo que arrancó a construirse. BLOCKED no está: una tarea trabada porque su
 * predecesora sigue abierta está esperando, no se adelantó.
 */
const STARTED = new Set(["IN_PROGRESS", "IN_REVIEW"]);

export function buildProjectMap(input: {
  tasks: MapTaskInput[];
  phases: MapPhaseInput[];
  relations: MapRelationInput[];
  now: number;
}): ProjectMap {
  const { tasks, now } = input;
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const children = new Map<string, string[]>();
  for (const t of tasks) {
    if (t.parentId && byId.has(t.parentId)) {
      children.set(t.parentId, [...(children.get(t.parentId) ?? []), t.id]);
    }
  }
  // Sólo hojas: una tarea con subtareas agrupa, no se construye.
  const leaves = tasks.filter((t) => !children.has(t.id));
  const leafIds = new Set(leaves.map((t) => t.id));

  /** Las hojas de una tarea: ella misma si es hoja, si no sus descendientes. */
  const leavesOf = (id: string): string[] => {
    if (leafIds.has(id)) return [id];
    return (children.get(id) ?? []).flatMap(leavesOf);
  };

  // Una precedencia sobre una tarea madre vale para todas sus hojas.
  const preds = new Map<string, Set<string>>();
  for (const l of leaves) preds.set(l.id, new Set());
  for (const r of input.relations) {
    if (!byId.has(r.fromId) || !byId.has(r.toId)) continue;
    for (const a of leavesOf(r.fromId)) {
      for (const b of leavesOf(r.toId)) {
        if (a !== b) preds.get(b)!.add(a);
      }
    }
  }

  const graph = new Map([...preds].map(([k, v]) => [k, [...v]]));
  const waveOf = dependencyLayers(graph);

  const done = (id: string) => byId.get(id)!.status === "COMPLETED";
  const closed = (id: string) => CLOSED.has(byId.get(id)!.status);
  const stateOf = (t: MapTaskInput, pending: number): NodeState => {
    switch (t.status) {
      case "COMPLETED":
        return "done";
      case "CANCELLED":
        return "cancelled";
      case "IN_PROGRESS":
        return "building";
      case "IN_REVIEW":
        return "review";
      case "BLOCKED":
        return "blocked";
      default:
        return pending > 0 ? "waiting" : "ready";
    }
  };

  // Cuánto habilita cada una, contando de rebote, sobre lo que falta.
  const dependents = new Map<string, string[]>();
  for (const [b, ps] of preds) for (const a of ps) dependents.set(a, [...(dependents.get(a) ?? []), b]);
  const unlocks = (id: string) => {
    const seen = new Set<string>();
    const stack = [...(dependents.get(id) ?? [])];
    while (stack.length) {
      const n = stack.pop()!;
      if (seen.has(n) || closed(n)) continue;
      seen.add(n);
      stack.push(...(dependents.get(n) ?? []));
    }
    return seen.size;
  };

  // Cadena más larga de lo abierto: cuántas olas faltan, como mínimo, aunque
  // haya agentes de sobra. Es el piso del proyecto.
  const depth = new Map<string, number>();
  const visiting = new Set<string>();
  const chain = (id: string): number => {
    const c = depth.get(id);
    if (c !== undefined) return c;
    if (closed(id) || visiting.has(id)) return 0;
    visiting.add(id);
    let best = 0;
    for (const n of dependents.get(id) ?? []) best = Math.max(best, chain(n));
    visiting.delete(id);
    depth.set(id, best + 1);
    return best + 1;
  };
  const remainingWaves = leaves.reduce((m, l) => Math.max(m, chain(l.id)), 0);
  /*
    Camino crítico con duraciones (CPM): lo más temprano que puede arrancar y
    terminar cada tarea, hacia adelante, y lo más tarde que puede hacerlo sin
    correr el final, hacia atrás. La diferencia es la holgura; lo que no tiene
    holgura es crítico.

    La duración sale de las horas estimadas —a ocho por día—, si no del rango de
    fechas de la tarea, y si no se asume un día y se dice. Lo cerrado dura cero:
    lo que importa es lo que falta.
  */
  const duration = (t: MapTaskInput): { days: number; assumed: boolean } => {
    if (CLOSED.has(t.status)) return { days: 0, assumed: false };
    if (t.estimatedHours && t.estimatedHours > 0) return { days: Math.max(0.5, t.estimatedHours / 8), assumed: false };
    if (t.startOn && t.dueOn && t.dueOn >= t.startOn) {
      return { days: Math.max(0.5, Math.round((t.dueOn - t.startOn) / DAY_MS) + 1), assumed: false };
    }
    return { days: 1, assumed: true };
  };
  const dur = new Map(leaves.map((l) => [l.id, duration(l)]));
  const order = [...leaves].sort((a, b) => (waveOf.get(a.id) ?? 0) - (waveOf.get(b.id) ?? 0));
  const es = new Map<string, number>();
  const ef = new Map<string, number>();
  for (const l of order) {
    const start = Math.max(0, ...[...preds.get(l.id)!].map((p) => ef.get(p) ?? 0));
    es.set(l.id, start);
    ef.set(l.id, start + dur.get(l.id)!.days);
  }
  const projectEnd = Math.max(0, ...ef.values());
  const lf = new Map<string, number>();
  for (const l of [...order].reverse()) {
    const succ = (dependents.get(l.id) ?? []).map((n) => lf.get(n)! - dur.get(n)!.days);
    lf.set(l.id, succ.length > 0 ? Math.min(...succ) : projectEnd);
  }
  const slackOf = (id: string) => {
    const v = lf.get(id)! - dur.get(id)!.days - es.get(id)!;
    return Math.round(v * 10) / 10;
  };
  // Sin precedencias no hay cadena que marcar: sería "la tarea más larga", que
  // no dice nada que la lista no diga.
  const critical = new Set<string>();
  if (remainingWaves > 1) {
    for (const l of leaves) if (!closed(l.id) && slackOf(l.id) <= 0) critical.add(l.id);
  }

  const phaseOrder = [...input.phases].sort((a, b) => a.order - b.order);
  const usedLanes = new Set(leaves.map((t) => t.phaseId ?? NO_PHASE));
  const lanes = [
    ...phaseOrder.filter((p) => usedLanes.has(p.id)).map((p) => ({ id: p.id, name: p.name })),
    ...(usedLanes.has(NO_PHASE) ? [{ id: NO_PHASE, name: "No phase" }] : []),
  ];
  // Una fase que no está entre las del proyecto cae en "sin fase".
  const laneIds = new Set(lanes.map((l) => l.id));

  const nodes: MapNode[] = leaves.map((t) => {
    const pending = [...preds.get(t.id)!].filter((p) => !done(p) && byId.get(p)!.status !== "CANCELLED").length;
    const state = stateOf(t, pending);
    const lane = t.phaseId && laneIds.has(t.phaseId) ? t.phaseId : NO_PHASE;
    return {
      id: t.id,
      code: t.code,
      title: t.title,
      parentTitle: t.parentId ? (byId.get(t.parentId)?.title ?? null) : null,
      state,
      wave: waveOf.get(t.id) ?? 0,
      lane,
      owner: t.owner,
      agentic: t.agentNotes > 0,
      stalled: state === "building" && t.agentNotes > 0 && now - t.lastTrace > STALL_MS,
      // El vencimiento es un día, no un instante: vence cuando termina ese día.
      overdue: !CLOSED.has(t.status) && t.dueOn !== null && t.dueOn + DAY_MS <= now,
      dueOn: t.dueOn,
      pendingDeps: pending,
      unlocks: closed(t.id) ? 0 : unlocks(t.id),
      critical: critical.has(t.id),
      durationDays: dur.get(t.id)!.days,
      assumedDuration: dur.get(t.id)!.assumed,
      slackDays: closed(t.id) ? null : slackOf(t.id),
      rework: t.rework ?? 0,
      lastNote: t.lastNote ?? null,
    };
  });
  if (!laneIds.has(NO_PHASE) && nodes.some((n) => n.lane === NO_PHASE)) {
    lanes.push({ id: NO_PHASE, name: "No phase" });
  }

  const edges: MapEdge[] = [];
  for (const [b, ps] of preds) {
    for (const a of ps) {
      const sa = byId.get(a)!.status;
      const sb = byId.get(b)!.status;
      const kind: MapEdge["kind"] =
        sa === "COMPLETED" || sa === "CANCELLED"
          ? "met"
          : STARTED.has(sb) || sb === "COMPLETED"
            ? "violated"
            : "open";
      edges.push({ fromId: a, toId: b, kind });
    }
  }

  const count = (s: NodeState) => nodes.filter((n) => n.state === s).length;
  const counted = nodes.length - count("cancelled");
  const summary: MapSummary = {
    done: count("done"),
    building: count("building"),
    review: count("review"),
    blocked: count("blocked"),
    ready: count("ready"),
    waiting: count("waiting"),
    cancelled: count("cancelled"),
    total: nodes.length,
    progress: counted > 0 ? Math.round((count("done") / counted) * 100) : 0,
    remainingWaves,
    criticalDays: Math.round(projectEnd * 10) / 10,
    dominant: (() => {
      const top = nodes
        .filter((n) => n.critical)
        .reduce<MapNode | null>((m, n) => (!m || n.durationDays > m.durationDays ? n : m), null);
      return top && projectEnd > 0 && top.durationDays > projectEnd / 2
        ? { id: top.id, code: top.code, days: Math.round(top.durationDays * 10) / 10 }
        : null;
    })(),
    assumedDurations: leaves.filter((l) => dur.get(l.id)!.assumed).length,
    agentsBuilding: nodes.filter((n) => n.state === "building" && n.agentic && !n.stalled).length,
    stalled: nodes.filter((n) => n.stalled).length,
    overdue: nodes.filter((n) => n.overdue).length,
  };

  return {
    lanes,
    waves: nodes.reduce((m, n) => Math.max(m, n.wave + 1), 0),
    nodes,
    edges,
    summary,
  };
}

// ─── Miniatura ─────────────────────────────────────────────────────────────

/**
 * El color de un nodo en la miniatura. Manda lo que pide atención: lo bloqueado
 * sobre lo atrasado, lo atrasado sobre el resto.
 */
export type MiniTone = "done" | "working" | "late" | "blocked" | "pending";

/** Lo que se muestra de una tarea al pasar el cursor por su punto. */
export type MiniInfo = {
  code: string | null;
  title: string;
  state: NodeState;
  agentic: boolean;
  stalled: boolean;
  overdue: boolean;
  dueOn: number | null;
  owner: string | null;
};

/** Lo que se muestra de una fase al pasar el cursor por su punto. */
export type MiniPhase = { name: string; total: number } & Record<MiniTone, number>;

export type MiniGraph = {
  nodes: {
    id: string;
    x: number;
    y: number;
    tone: MiniTone | "hub" | "root";
    /** Sólo en las tareas. */
    info?: MiniInfo;
    /** Sólo en las fases: su nombre y cómo vienen sus tareas. */
    phase?: MiniPhase;
  }[];
  links: { a: number; b: number; kind: "dep" | "tree" }[];
  /** Radio de una tarea en la caja de `MINI_W` × `MINI_H`. */
  r: number;
};

/** Caja de referencia de la miniatura, en píxeles: la simulación usa su proporción. */
export const MINI_W = 300;
export const MINI_H = 150;
const MINI_PAD = 10;

export function miniTone(n: MapNode): MiniTone {
  if (n.state === "blocked") return "blocked";
  if (n.state === "done") return "done";
  if (n.overdue || n.stalled) return "late";
  if (n.state === "building" || n.state === "review") return "working";
  return "pending";
}

/**
 * El proyecto como grafo en miniatura, dispuesto por fuerzas: los nodos se
 * repelen, las aristas los atraen, y lo conectado queda junto.
 *
 * Las aristas son relaciones que existen: el proyecto con sus fases, cada fase
 * con sus tareas, y las precedencias. Sin la jerarquía, un proyecto sin
 * precedencias cargadas —casi todos los de Plataforma— sería una nube de puntos
 * sueltos; con ella siempre es un grafo conexo, y cada fase se ve como un racimo.
 *
 * Determinista: las posiciones iniciales salen del orden, no del azar, así que
 * el mismo proyecto se dibuja igual cada vez. Coordenadas en [0, 1].
 */
export function buildMiniGraph(map: ProjectMap, iterations = 300): MiniGraph {
  const tasks = map.nodes.filter((n) => n.state !== "cancelled");
  // Más tareas, nodos más chicos: sesenta del tamaño de seis no entran.
  const r = Math.max(3, Math.min(9, 44 / Math.sqrt(Math.max(1, tasks.length))));
  const index = new Map<string, number>();
  const nodes: MiniGraph["nodes"] = [];
  const add = (id: string, tone: MiniGraph["nodes"][number]["tone"]) => {
    index.set(id, nodes.length);
    nodes.push({ id, x: 0, y: 0, tone });
  };
  if (tasks.length === 0) return { nodes, links: [], r };

  const lanes = map.lanes.filter((l) => tasks.some((t) => t.lane === l.id));
  // Con una sola fase, la fase no agrega forma: las tareas cuelgan del proyecto.
  const useLanes = lanes.length > 1;
  add("root", "root");
  if (useLanes) {
    for (const l of lanes) {
      add(`lane:${l.id}`, "hub");
      const own = tasks.filter((t) => t.lane === l.id);
      const phase: MiniPhase = { name: l.name, total: own.length, done: 0, working: 0, late: 0, blocked: 0, pending: 0 };
      for (const t of own) phase[miniTone(t)] += 1;
      nodes[nodes.length - 1].phase = phase;
    }
  }
  for (const t of tasks) {
    add(t.id, miniTone(t));
    nodes[nodes.length - 1].info = {
      code: t.code,
      title: t.title,
      state: t.state,
      agentic: t.agentic,
      stalled: t.stalled,
      overdue: t.overdue,
      dueOn: t.dueOn,
      owner: t.owner?.name ?? null,
    };
  }

  const links: MiniGraph["links"] = [];
  if (useLanes) for (const l of lanes) links.push({ a: 0, b: index.get(`lane:${l.id}`)!, kind: "tree" });
  for (const t of tasks) {
    links.push({ a: useLanes ? index.get(`lane:${t.lane}`)! : 0, b: index.get(t.id)!, kind: "tree" });
  }
  for (const e of map.edges) {
    const a = index.get(e.fromId);
    const b = index.get(e.toId);
    if (a !== undefined && b !== undefined) links.push({ a, b, kind: "dep" });
  }

  // Se simula en la proporción de la caja: estirar después deforma las distancias.
  const AR = MINI_W / MINI_H;
  const n = nodes.length;
  nodes.forEach((p, i) => {
    const a = i * 2.399963; // ángulo áureo: espiral sin nodos encimados
    const rad = Math.sqrt((i + 0.5) / n) * 0.45;
    p.x = AR / 2 + rad * AR * Math.cos(a);
    p.y = 0.5 + rad * Math.sin(a);
  });

  const k = Math.sqrt(AR / n);
  let temp = 0.15 * AR;
  const cool = temp / (iterations + 1);
  const dx = new Float64Array(n);
  const dy = new Float64Array(n);

  for (let it = 0; it < iterations; it++) {
    dx.fill(0);
    dy.fill(0);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        let ex = nodes[i].x - nodes[j].x;
        let ey = nodes[i].y - nodes[j].y;
        let d = Math.hypot(ex, ey);
        if (d < 1e-6) {
          ex = 1e-3 * (i - j);
          ey = 1e-3;
          d = Math.hypot(ex, ey);
        }
        const f = (k * k) / d;
        dx[i] += (ex / d) * f;
        dy[i] += (ey / d) * f;
        dx[j] -= (ex / d) * f;
        dy[j] -= (ey / d) * f;
      }
    }
    for (const l of links) {
      const ex = nodes[l.a].x - nodes[l.b].x;
      const ey = nodes[l.a].y - nodes[l.b].y;
      const d = Math.max(1e-6, Math.hypot(ex, ey));
      // Las precedencias tiran más que la jerarquía: son la forma del trabajo.
      const f = ((d * d) / k) * (l.kind === "dep" ? 1 : 0.45);
      dx[l.a] -= (ex / d) * f;
      dy[l.a] -= (ey / d) * f;
      dx[l.b] += (ex / d) * f;
      dy[l.b] += (ey / d) * f;
    }
    for (let i = 0; i < n; i++) {
      // Gravedad suave hacia el centro: que lo suelto no se vaya al borde.
      dx[i] += (AR / 2 - nodes[i].x) * k * 0.3;
      dy[i] += (0.5 - nodes[i].y) * k * 0.3 * AR;
      const d = Math.max(1e-6, Math.hypot(dx[i], dy[i]));
      const step = Math.min(d, temp);
      nodes[i].x += (dx[i] / d) * step;
      nodes[i].y += (dy[i] / d) * step;
    }
    temp -= cool;
  }

  // A píxeles de la caja, conservando la proporción de lo simulado.
  const xs = nodes.map((p) => p.x);
  const ys = nodes.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const innerW = MINI_W - 2 * MINI_PAD;
  const innerH = MINI_H - 2 * MINI_PAD;
  const scale = Math.min(innerW / Math.max(1e-6, x1 - x0), innerH / Math.max(1e-6, y1 - y0));
  const offX = MINI_PAD + (innerW - (x1 - x0) * scale) / 2;
  const offY = MINI_PAD + (innerH - (y1 - y0) * scale) / 2;
  const px = nodes.map((p) => ({ x: offX + (p.x - x0) * scale, y: offY + (p.y - y0) * scale }));

  // Última pasada: separar lo que quedó encimado, que la simulación no garantiza.
  const radius = (i: number) => (nodes[i].tone === "root" || nodes[i].tone === "hub" ? r * 0.5 : r);
  for (let it = 0; it < 60; it++) {
    let moved = false;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const ex = px[j].x - px[i].x;
        const ey = px[j].y - px[i].y;
        const d = Math.hypot(ex, ey) || 1e-3;
        const min = radius(i) + radius(j) + 1.5;
        if (d >= min) continue;
        const push = (min - d) / 2;
        const ux = ex / d;
        const uy = ey / d;
        px[i].x -= ux * push;
        px[i].y -= uy * push;
        px[j].x += ux * push;
        px[j].y += uy * push;
        moved = true;
      }
    }
    for (const p of px) {
      p.x = Math.min(MINI_W - MINI_PAD, Math.max(MINI_PAD, p.x));
      p.y = Math.min(MINI_H - MINI_PAD, Math.max(MINI_PAD, p.y));
    }
    if (!moved) break;
  }

  // Redondeado a décimas de píxel: sobra para la caja, y la carga que viaja al
  // navegador es la mitad.
  const round = (v: number) => Math.round(v * 1000) / 1000;
  nodes.forEach((p, i) => {
    p.x = round((px[i].x - MINI_PAD) / innerW);
    p.y = round((px[i].y - MINI_PAD) / innerH);
  });
  return { nodes, links, r };
}
