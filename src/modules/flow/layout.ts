/**
 * El trabajo como un grafo de ramas: cada proyecto es una rama que se abre del
 * roadmap cuando arranca y se vuelve a unir cuando cierra, y el tiempo corre
 * hacia abajo, sprint por sprint.
 *
 * El Gantt contesta "cuándo" fila por fila, y ahí el paralelismo queda
 * repartido: para saber cuántas cosas estaban abiertas en el sprint 14 hay que
 * contar barras a ojo. Acá el ancho del grafo en cada fila **es** el
 * paralelismo, y al lado se lee contra cuánta gente lo sostiene. Ramas por
 * persona por encima de uno es paralelismo aparente: no se hacen dos cosas a
 * la vez, se alterna entre dos.
 *
 * No necesita dependencias para decir algo —Plataforma casi no las carga—,
 * pero si las hay las dibuja, y marca las que se violan.
 *
 * Todo en `YYYY-MM-DD`: se comparan como texto y no hay zona horaria que se
 * cuele. Edge-safe: sin Prisma ni `server-only`.
 */

/** Un tramo de tiempo, con los dos extremos incluidos. */
export type FlowBucket = { key: string; label: string; start: string; end: string };

export type FlowTaskInput = {
  id: string;
  parentId: string | null;
  status: string;
  startOn: string | null;
  dueOn: string | null;
  completedOn: string | null;
  owner: { id: string; name: string } | null;
};

export type FlowProjectInput = {
  id: string;
  name: string;
  status: string;
  progress: number;
  start: string | null;
  end: string | null;
  tasks: FlowTaskInput[];
};

/** `fromId` tiene que terminar antes de que empiece `toId`. */
export type FlowEdgeInput = { fromId: string; toId: string; derived: boolean };

/** Lo que pasó —o tiene que pasar— en una rama durante un tramo. */
export type BranchMark = { bucket: number; done: number; pending: number; overdue: number };

export type FlowBranch = {
  id: string;
  name: string;
  status: string;
  progress: number;
  lane: number;
  /** Índice de color estable por rama, no por carril: dos ramas que se suceden en el mismo carril no se confunden. */
  color: number;
  from: number;
  to: number;
  /** Tramo del fin comprometido, si lo hay. En una rama vencida queda antes de `to`. */
  planEnd: number | null;
  closed: boolean;
  cancelled: boolean;
  /** Abierta y con el fin comprometido ya pasado. */
  overdue: boolean;
  /** Abierta y sin fin comprometido: se dibuja hasta hoy y no se sabe más. */
  openEnded: boolean;
  /** Empieza o termina fuera de la ventana. */
  clippedStart: boolean;
  clippedEnd: boolean;
  marks: BranchMark[];
  openTasks: number;
  doneTasks: number;
};

export type FlowLink = {
  fromId: string;
  toId: string;
  fromBucket: number;
  toBucket: number;
  derived: boolean;
  /** La sucesora arrancó en un tramo anterior al cierre de la predecesora. */
  conflict: boolean;
};

export type FlowRowStats = {
  /** Ramas abiertas en el tramo. Las canceladas no cuentan: no son trabajo. */
  open: number;
  /** Tareas hoja cerradas en el tramo. */
  done: number;
  /** Personas con alguna tarea activa en el tramo. */
  people: number;
  /** En cuántas ramas distintas trabaja, en promedio, cada una de esas personas. */
  branchesPerPerson: number | null;
  /** Quien más ramas toca en el tramo. */
  busiest: { name: string; branches: number } | null;
};

export type FlowLayout = {
  buckets: FlowBucket[];
  /** Tramo que contiene hoy; -1 o `buckets.length` si hoy cae fuera. */
  todayIndex: number;
  branches: FlowBranch[];
  links: FlowLink[];
  rows: FlowRowStats[];
  lanes: number;
  peak: { open: number; bucket: number } | null;
  /** Proyectos sin ninguna fecha: no se pueden dibujar y se declaran. */
  undated: string[];
  /** Promedio de tareas cerradas en los últimos tres tramos terminados. */
  throughput: number | null;
};

const CLOSED = new Set(["COMPLETED", "CANCELLED"]);

const minYmd = (xs: (string | null)[]) =>
  xs.reduce<string | null>((m, x) => (x && (!m || x < m) ? x : m), null);
const maxYmd = (xs: (string | null)[]) =>
  xs.reduce<string | null>((m, x) => (x && (!m || x > m) ? x : m), null);

/**
 * En qué tramo cae una fecha. Antes del primero da -1 y después del último da
 * `buckets.length`; en un hueco entre dos tramos, el siguiente —el fin de
 * semana entre dos sprints pertenece al que viene—.
 */
export function bucketIndex(buckets: FlowBucket[], ymd: string): number {
  if (buckets.length === 0 || ymd < buckets[0].start) return -1;
  for (let i = 0; i < buckets.length; i++) {
    if (ymd <= buckets[i].end) return i;
  }
  return buckets.length;
}

/**
 * Carriles para las ramas: el menor libre, como `git log --graph`. Un carril
 * se libera en la fila siguiente a la unión de su rama.
 *
 * Si una rama tiene una predecesora cuyo carril quedó libre, lo hereda: la
 * sucesora se lee como la continuación de la otra, que es lo que es.
 */
function assignLanes(
  branches: { id: string; from: number; to: number; name: string }[],
  predecessors: Map<string, string[]>
): Map<string, number> {
  const order = [...branches].sort(
    (a, b) => a.from - b.from || a.to - b.to || a.name.localeCompare(b.name)
  );
  const laneOf = new Map<string, number>();
  const laneEnd: number[] = [];

  for (const b of order) {
    const free = (l: number) => laneEnd[l] < b.from;
    let lane = -1;
    for (const p of predecessors.get(b.id) ?? []) {
      const l = laneOf.get(p);
      if (l !== undefined && free(l) && (lane === -1 || l < lane)) lane = l;
    }
    if (lane === -1) lane = laneEnd.findIndex((_, l) => free(l));
    if (lane === -1) lane = laneEnd.length;
    laneEnd[lane] = b.to;
    laneOf.set(b.id, lane);
  }
  return laneOf;
}

export function buildFlowLayout(input: {
  projects: FlowProjectInput[];
  edges: FlowEdgeInput[];
  buckets: FlowBucket[];
  today: string;
}): FlowLayout {
  const { buckets, today } = input;
  const n = buckets.length;
  const clamp = (i: number) => Math.min(Math.max(i, 0), n - 1);
  const rawToday = bucketIndex(buckets, today);
  const todayIndex = rawToday;

  const empty: FlowLayout = {
    buckets,
    todayIndex,
    branches: [],
    links: [],
    rows: buckets.map(() => ({ open: 0, done: 0, people: 0, branchesPerPerson: null, busiest: null })),
    lanes: 0,
    peak: null,
    undated: [],
    throughput: null,
  };
  if (n === 0) return { ...empty, undated: input.projects.map((p) => p.name) };

  const undated: string[] = [];
  type Draft = Omit<FlowBranch, "lane" | "color">;
  const drafts: Draft[] = [];
  /** Tarea hoja activa: dónde arranca y termina, en tramos, y de quién es. */
  const activity: { branchId: string; from: number; to: number; owner: { id: string; name: string } }[] = [];

  for (const p of input.projects) {
    const parents = new Set(p.tasks.map((t) => t.parentId).filter(Boolean));
    // Sólo hojas: una tarea con subtareas no es trabajo en sí misma, y
    // contarla junto a sus hijas suma dos veces lo mismo.
    const leaves = p.tasks.filter((t) => !parents.has(t.id) && t.status !== "CANCELLED");

    const startYmd =
      p.start ?? minYmd(leaves.flatMap((t) => [t.startOn, t.dueOn, t.completedOn]));
    if (!startYmd) {
      undated.push(p.name);
      continue;
    }

    const closed = CLOSED.has(p.status);
    const planEndYmd = p.end ?? maxYmd(leaves.flatMap((t) => [t.dueOn, t.completedOn]));

    const rawFrom = bucketIndex(buckets, startYmd);
    const from = clamp(rawFrom);
    const started = startYmd <= today;
    const planEnd = planEndYmd ? clamp(bucketIndex(buckets, planEndYmd)) : null;
    const rawPlanEnd = planEndYmd ? bucketIndex(buckets, planEndYmd) : null;

    let to: number;
    let rawTo: number;
    if (closed) {
      rawTo = planEndYmd ? bucketIndex(buckets, planEndYmd) : rawFrom;
      to = clamp(rawTo);
    } else if (started) {
      // Lo abierto sigue abierto hoy, aunque su plan diga que ya terminó.
      rawTo = Math.max(rawPlanEnd ?? rawToday, rawToday);
      to = clamp(rawTo);
    } else {
      rawTo = rawPlanEnd ?? rawFrom;
      to = clamp(rawTo);
    }
    to = Math.max(to, from);
    // Entera fuera de la ventana: no es parte de lo que se está mirando.
    if (rawTo < 0 || rawFrom >= n) continue;

    const marks = new Map<number, BranchMark>();
    const mark = (i: number) => {
      const b = Math.min(Math.max(clamp(i), from), to);
      let m = marks.get(b);
      if (!m) marks.set(b, (m = { bucket: b, done: 0, pending: 0, overdue: 0 }));
      return m;
    };
    let openTasks = 0;
    let doneTasks = 0;

    for (const t of leaves) {
      const isDone = t.status === "COMPLETED";
      if (isDone) doneTasks += 1;
      else openTasks += 1;

      const at = isDone ? (t.completedOn ?? t.dueOn) : t.dueOn;
      if (at) {
        const m = mark(bucketIndex(buckets, at));
        if (isDone) m.done += 1;
        else if (at < today) m.overdue += 1;
        else m.pending += 1;
      }

      if (t.owner) {
        const s = t.startOn ?? t.dueOn ?? t.completedOn;
        let e = isDone ? (t.completedOn ?? t.dueOn ?? t.startOn) : (t.dueOn ?? t.startOn);
        // Lo abierto y vencido sigue ocupando a alguien hoy.
        if (!isDone && e && e < today && (t.startOn ?? e) <= today) e = today;
        if (s && e) {
          const a = bucketIndex(buckets, s);
          const z = bucketIndex(buckets, e < s ? s : e);
          if (z >= 0 && a < n) {
            activity.push({ branchId: p.id, from: clamp(a), to: clamp(z), owner: t.owner });
          }
        }
      }
    }

    drafts.push({
      id: p.id,
      name: p.name,
      status: p.status,
      progress: p.progress,
      from,
      to,
      planEnd,
      closed,
      cancelled: p.status === "CANCELLED",
      overdue: !closed && !!planEndYmd && planEndYmd < today,
      openEnded: !closed && !planEndYmd,
      clippedStart: rawFrom < 0,
      clippedEnd: rawTo >= n,
      marks: [...marks.values()].sort((a, b) => a.bucket - b.bucket),
      openTasks,
      doneTasks,
    });
  }

  const byId = new Map(drafts.map((d) => [d.id, d]));
  const seen = new Set<string>();
  const predecessors = new Map<string, string[]>();
  const links: FlowLink[] = [];
  for (const e of input.edges) {
    const a = byId.get(e.fromId);
    const b = byId.get(e.toId);
    if (!a || !b || a.id === b.id) continue;
    const key = `${a.id}>${b.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    predecessors.set(b.id, [...(predecessors.get(b.id) ?? []), a.id]);
    links.push({
      fromId: a.id,
      toId: b.id,
      fromBucket: a.to,
      toBucket: b.from,
      derived: e.derived,
      conflict: b.from < a.to && !b.cancelled && !a.cancelled,
    });
  }

  const lanes = assignLanes(drafts, predecessors);
  const colorOrder = [...drafts].sort(
    (a, b) => a.from - b.from || a.name.localeCompare(b.name)
  );
  const colorOf = new Map(colorOrder.map((d, i) => [d.id, i]));
  const branches: FlowBranch[] = drafts
    .map((d) => ({ ...d, lane: lanes.get(d.id)!, color: colorOf.get(d.id)! }))
    .sort((a, b) => a.from - b.from || a.lane - b.lane);

  const rows: FlowRowStats[] = buckets.map((_, i) => {
    const open = branches.filter((b) => !b.cancelled && b.from <= i && i <= b.to).length;
    const done = branches.reduce(
      (s, b) => s + (b.marks.find((m) => m.bucket === i)?.done ?? 0),
      0
    );
    const perOwner = new Map<string, { name: string; branches: Set<string> }>();
    for (const a of activity) {
      if (a.from > i || i > a.to) continue;
      const o = perOwner.get(a.owner.id) ?? { name: a.owner.name, branches: new Set() };
      o.branches.add(a.branchId);
      perOwner.set(a.owner.id, o);
    }
    const people = perOwner.size;
    let total = 0;
    let busiest: FlowRowStats["busiest"] = null;
    for (const o of perOwner.values()) {
      total += o.branches.size;
      if (!busiest || o.branches.size > busiest.branches) {
        busiest = { name: o.name, branches: o.branches.size };
      }
    }
    return {
      open,
      done,
      people,
      branchesPerPerson: people > 0 ? Math.round((total / people) * 10) / 10 : null,
      busiest,
    };
  });

  let peak: FlowLayout["peak"] = null;
  rows.forEach((r, i) => {
    if (r.open > 0 && (!peak || r.open > peak.open)) peak = { open: r.open, bucket: i };
  });

  // Tramos terminados: los anteriores al de hoy.
  const closedRows = rows.slice(0, Math.max(0, Math.min(rawToday, n))).slice(-3);
  const throughput =
    closedRows.length > 0
      ? Math.round((closedRows.reduce((s, r) => s + r.done, 0) / closedRows.length) * 10) / 10
      : null;

  return {
    buckets,
    todayIndex,
    branches,
    links,
    rows,
    lanes: branches.reduce((m, b) => Math.max(m, b.lane + 1), 0),
    peak,
    undated,
    throughput,
  };
}

/**
 * Tramos de la ventana: los sprints que la tocan, y si no hay ninguno,
 * quincenas desde el lunes anterior al inicio. Sin tramos no hay grafo, y el
 * calendario de sprints puede no estar cargado todavía.
 */
export function buildBuckets(
  sprints: { id: string; name: string; start: string; end: string }[],
  from: string,
  to: string
): FlowBucket[] {
  const inRange = sprints
    .filter((s) => s.end >= from && s.start <= to)
    .sort((a, b) => a.start.localeCompare(b.start));
  if (inRange.length > 0) {
    return inRange.map((s) => ({ key: s.id, label: s.name, start: s.start, end: s.end }));
  }

  const out: FlowBucket[] = [];
  const d = new Date(`${from}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  const ymd = (x: Date) => x.toISOString().slice(0, 10);
  while (ymd(d) <= to && out.length < 104) {
    const start = ymd(d);
    d.setUTCDate(d.getUTCDate() + 13);
    const end = ymd(d);
    d.setUTCDate(d.getUTCDate() + 1);
    out.push({ key: start, label: start.slice(5).replace("-", "/"), start, end });
  }
  return out;
}
